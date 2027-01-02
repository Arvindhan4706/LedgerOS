import { z } from "zod";
import { and, desc, eq, inArray, isNull, lte } from "drizzle-orm";
import Decimal from "decimal.js";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const recurrenceEnum = z.enum(["weekly", "monthly", "yearly"]);

const createSchema = z.object({
  businessId: z.string().uuid(),
  type: z.enum(["income", "expense"]),
  category: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  amount: z.union([z.number(), z.string()]),
  currency: z.string().min(3).max(10),
  paymentMethod: z.string().max(40).nullable().optional(),
  txDate: z.string().min(1),
  notes: z.string().max(2000).nullable().optional(),
  tags: z.string().max(240).nullable().optional(),
  isRecurring: z.boolean().optional(),
  recurrence: recurrenceEnum.nullable().optional(),
  nextDueDate: z.string().nullable().optional(),
});

const patchSchema = z.object({
  id: z.string().uuid(),
  businessId: z.string().uuid(),
  type: z.enum(["income", "expense"]).optional(),
  category: z.string().min(1).max(80).optional(),
  title: z.string().min(1).max(200).optional(),
  amount: z.union([z.number(), z.string()]).optional(),
  currency: z.string().min(3).max(10).optional(),
  paymentMethod: z.string().max(40).nullable().optional(),
  txDate: z.string().min(1).optional(),
  notes: z.string().max(2000).nullable().optional(),
  tags: z.string().max(240).nullable().optional(),
  isRecurring: z.boolean().optional(),
  recurrence: recurrenceEnum.nullable().optional(),
  nextDueDate: z.string().nullable().optional(),
});

const settingsSchema = z.object({
  businessId: z.string().uuid(),
  monthlyBudget: z.union([z.number(), z.string()]).optional(),
  savingsTargetPct: z.union([z.number(), z.string()]).optional(),
  includeManualIncome: z.boolean().optional(),
  autoRunRecurring: z.boolean().optional(),
});

function toMonthKey(d: Date | string): string {
  const dt = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(dt.getTime())) return "";
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return key;
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });
}

function prevMonthKey(key: string): string {
  const [y, m] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 2, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
}

function getLastNMonths(anchorKey: string, count: number): string[] {
  const [y, m] = anchorKey.split("-").map(Number);
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(Date.UTC(y!, m! - 1 - i, 1));
    out.push(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

function advanceDate(date: Date, recurrence: string): Date {
  const next = new Date(date.getTime());
  if (recurrence === "weekly") {
    next.setUTCDate(next.getUTCDate() + 7);
  } else if (recurrence === "yearly") {
    next.setUTCFullYear(next.getUTCFullYear() + 1);
  } else {
    next.setUTCMonth(next.getUTCMonth() + 1);
  }
  return next;
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonOk({ transactions: [] });

    const { business } = await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    const typeParam = url.searchParams.get("type");
    const monthParam = url.searchParams.get("month"); // YYYY-MM or empty for all
    const forceRunRecurring = url.searchParams.get("runRecurring") === "1";

    // 1. Load tracker settings (with defaults)
    const [settingsRow] = await db
      .select()
      .from(schema.personalTrackerSettings)
      .where(eq(schema.personalTrackerSettings.businessId, business.id))
      .limit(1);

    const settings = {
      monthlyBudget: settingsRow ? Number(settingsRow.monthlyBudget) : 0,
      savingsTargetPct: settingsRow ? Number(settingsRow.savingsTargetPct) : 30,
      includeManualIncome: settingsRow ? settingsRow.includeManualIncome : true,
      autoRunRecurring: settingsRow ? settingsRow.autoRunRecurring : true,
    };

    // 2. Auto-run due recurring entries (safe transactional guard against duplicates)
    let autoCreatedCount = 0;
    const now = new Date();
    if (settings.autoRunRecurring || forceRunRecurring) {
      const dueRules = await db
        .select()
        .from(schema.personalTransactions)
        .where(
          and(
            eq(schema.personalTransactions.businessId, business.id),
            eq(schema.personalTransactions.isRecurring, true),
            lte(schema.personalTransactions.nextDueDate, now)
          )
        );

      for (const rule of dueRules) {
        if (!rule.recurrence || !rule.nextDueDate) continue;
        let nextDue = new Date(rule.nextDueDate.getTime());
        let safety = 0;
        const inserts: Array<typeof schema.personalTransactions.$inferInsert> = [];
        while (nextDue.getTime() <= now.getTime() && safety < 12) {
          safety += 1;
          inserts.push({
            businessId: business.id,
            type: rule.type,
            category: rule.category,
            title: rule.title,
            amount: rule.amount,
            currency: rule.currency,
            paymentMethod: rule.paymentMethod,
            txDate: new Date(nextDue.getTime()),
            notes: rule.notes ? `${rule.notes} (auto-logged)` : "Auto-logged from recurring rule",
            tags: rule.tags,
            isRecurring: false,
            recurrence: null,
            nextDueDate: null,
            autoGenerated: true,
          });
          nextDue = advanceDate(nextDue, rule.recurrence);
        }
        if (inserts.length > 0) {
          await db.transaction(async (tx) => {
            await tx.insert(schema.personalTransactions).values(inserts);
            await tx
              .update(schema.personalTransactions)
              .set({ nextDueDate: nextDue, updatedAt: new Date() })
              .where(eq(schema.personalTransactions.id, rule.id));
          });
          autoCreatedCount += inserts.length;
        }
      }
    }

    // 3. Parallel fetch: all personal transactions, completed payments, manual income, pending invoices
    const [allTx, completedPayments, manualIncomeRows, openInvoices] = await Promise.all([
      db
        .select()
        .from(schema.personalTransactions)
        .where(eq(schema.personalTransactions.businessId, business.id))
        .orderBy(desc(schema.personalTransactions.txDate), desc(schema.personalTransactions.createdAt)),
      db
        .select({
          id: schema.payments.id,
          amount: schema.payments.amount,
          currency: schema.payments.currency,
          paymentMethod: schema.payments.paymentMethod,
          paidAt: schema.payments.paidAt,
          referenceNumber: schema.payments.referenceNumber,
          clientName: schema.clients.name,
          clientCompany: schema.clients.companyName,
          invoiceNumber: schema.invoices.invoiceNumber,
        })
        .from(schema.payments)
        .leftJoin(schema.clients, eq(schema.payments.clientId, schema.clients.id))
        .leftJoin(schema.invoices, eq(schema.payments.invoiceId, schema.invoices.id))
        .where(
          and(
            eq(schema.payments.businessId, business.id),
            eq(schema.payments.status, "completed")
          )
        )
        .orderBy(desc(schema.payments.paidAt)),
      settings.includeManualIncome
        ? db
            .select({
              id: schema.incomeEntries.id,
              amount: schema.incomeEntries.amount,
              currency: schema.incomeEntries.currency,
              source: schema.incomeEntries.source,
              category: schema.incomeEntries.category,
              description: schema.incomeEntries.description,
              receivedAt: schema.incomeEntries.receivedAt,
            })
            .from(schema.incomeEntries)
            .where(
              and(
                eq(schema.incomeEntries.businessId, business.id),
                isNull(schema.incomeEntries.paymentId)
              )
            )
            .orderBy(desc(schema.incomeEntries.receivedAt))
        : Promise.resolve([]),
      db
        .select({
          status: schema.invoices.status,
          balanceDue: schema.invoices.balanceDue,
        })
        .from(schema.invoices)
        .where(eq(schema.invoices.businessId, business.id)),
    ]);

    const activeMonthKey =
      monthParam && /^\d{4}-\d{2}$/.test(monthParam)
        ? monthParam
        : toMonthKey(now);
    const filterByMonth = Boolean(monthParam && /^\d{4}-\d{2}$/.test(monthParam));
    const prevKey = prevMonthKey(activeMonthKey);

    // 4. Aggregate Auto-Synced Total Project Earnings (no double-counting)
    let paymentsEarnedAll = new Decimal(0);
    let manualIncomeAll = new Decimal(0);
    const earnedByMonth = new Map<string, Decimal>();

    type EarningFeedItem = {
      id: string;
      sourceType: "payment" | "income";
      label: string;
      subtitle: string;
      amount: string;
      currency: string;
      date: string;
    };
    const earningFeed: EarningFeedItem[] = [];

    for (const p of completedPayments) {
      const amt = new Decimal(p.amount || 0);
      paymentsEarnedAll = paymentsEarnedAll.plus(amt);
      const mk = toMonthKey(p.paidAt);
      if (mk) earnedByMonth.set(mk, (earnedByMonth.get(mk) ?? new Decimal(0)).plus(amt));
      earningFeed.push({
        id: `pay-${p.id}`,
        sourceType: "payment",
        label: p.invoiceNumber ? `Invoice ${p.invoiceNumber}` : "Project Payment",
        subtitle: [p.clientCompany || p.clientName, p.paymentMethod].filter(Boolean).join(" · "),
        amount: amt.toFixed(2),
        currency: p.currency,
        date: p.paidAt.toISOString(),
      });
    }

    for (const inc of manualIncomeRows) {
      const amt = new Decimal(inc.amount || 0);
      manualIncomeAll = manualIncomeAll.plus(amt);
      const mk = toMonthKey(inc.receivedAt);
      if (mk) earnedByMonth.set(mk, (earnedByMonth.get(mk) ?? new Decimal(0)).plus(amt));
      earningFeed.push({
        id: `inc-${inc.id}`,
        sourceType: "income",
        label: inc.description || inc.source,
        subtitle: [inc.source, inc.category].filter(Boolean).join(" · "),
        amount: amt.toFixed(2),
        currency: inc.currency,
        date: inc.receivedAt.toISOString(),
      });
    }

    earningFeed.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const totalEarnedAll = paymentsEarnedAll.plus(manualIncomeAll);
    const earnedActiveMonth = earnedByMonth.get(activeMonthKey) ?? new Decimal(0);
    const earnedPrevMonth = earnedByMonth.get(prevKey) ?? new Decimal(0);

    // 5. Pending from Invoices (expected future project money)
    let pendingFromInvoices = new Decimal(0);
    let overdueCount = 0;
    for (const inv of openInvoices) {
      if (["sent", "partial", "overdue", "viewed"].includes(inv.status)) {
        pendingFromInvoices = pendingFromInvoices.plus(new Decimal(inv.balanceDue || 0));
      }
      if (inv.status === "overdue") overdueCount += 1;
    }

    // 6. Aggregate Personal Spending & Extra Income
    let spentAll = new Decimal(0);
    let personalIncomeAll = new Decimal(0);
    const spentByMonth = new Map<string, Decimal>();
    const extraIncomeByMonth = new Map<string, Decimal>();

    for (const t of allTx) {
      const amt = new Decimal(t.amount || 0);
      const mk = toMonthKey(t.txDate);
      if (t.type === "expense") {
        spentAll = spentAll.plus(amt);
        if (mk) spentByMonth.set(mk, (spentByMonth.get(mk) ?? new Decimal(0)).plus(amt));
      } else {
        personalIncomeAll = personalIncomeAll.plus(amt);
        if (mk) extraIncomeByMonth.set(mk, (extraIncomeByMonth.get(mk) ?? new Decimal(0)).plus(amt));
      }
    }

    const spentActiveMonth = spentByMonth.get(activeMonthKey) ?? new Decimal(0);
    const spentPrevMonth = spentByMonth.get(prevKey) ?? new Decimal(0);
    const extraActiveMonth = extraIncomeByMonth.get(activeMonthKey) ?? new Decimal(0);
    const totalInflowActiveMonth = earnedActiveMonth.plus(extraActiveMonth);
    const totalInflowAll = totalEarnedAll.plus(personalIncomeAll);

    // 7. Filter transactions returned for current view
    const filteredTx = allTx.filter((t) => {
      if (typeParam === "income" || typeParam === "expense") {
        if (t.type !== typeParam) return false;
      }
      if (filterByMonth && toMonthKey(t.txDate) !== activeMonthKey) return false;
      return true;
    });

    // 8. 6-month trend
    const trendMonths = getLastNMonths(activeMonthKey, 6);
    const monthlyTrend = trendMonths.map((mk) => {
      const e = (earnedByMonth.get(mk) ?? new Decimal(0)).plus(
        extraIncomeByMonth.get(mk) ?? new Decimal(0)
      );
      const s = spentByMonth.get(mk) ?? new Decimal(0);
      const saved = e.minus(s);
      return {
        month: mk,
        label: monthLabel(mk),
        earned: Number(e.toFixed(2)),
        spent: Number(s.toFixed(2)),
        saved: Number(saved.toFixed(2)),
        savingsRate: e.gt(0) ? Number(saved.div(e).mul(100).toFixed(1)) : 0,
      };
    });

    // 9. Active recurring rules
    const recurringRules = allTx
      .filter((t) => t.isRecurring)
      .sort((a, b) => {
        const at = a.nextDueDate ? a.nextDueDate.getTime() : Number.MAX_SAFE_INTEGER;
        const bt = b.nextDueDate ? b.nextDueDate.getTime() : Number.MAX_SAFE_INTEGER;
        return at - bt;
      });

    // 10. Smart Alerts
    const alerts: Array<{ level: "info" | "warning" | "danger"; message: string }> = [];
    if (autoCreatedCount > 0) {
      alerts.push({
        level: "info",
        message: `Auto-logged ${autoCreatedCount} due recurring ${autoCreatedCount === 1 ? "entry" : "entries"} for you.`,
      });
    }
    if (settings.monthlyBudget > 0) {
      const pct = spentActiveMonth.div(settings.monthlyBudget).mul(100).toNumber();
      if (pct >= 100) {
        alerts.push({
          level: "danger",
          message: `You exceeded your monthly budget (${pct.toFixed(0)}% used for ${activeMonthKey}).`,
        });
      } else if (pct >= 80) {
        alerts.push({
          level: "warning",
          message: `Approaching monthly budget limit (${pct.toFixed(0)}% used for ${activeMonthKey}).`,
        });
      }
    }
    if (spentActiveMonth.gt(totalInflowActiveMonth) && spentActiveMonth.gt(0)) {
      alerts.push({
        level: "warning",
        message: `Spending in ${activeMonthKey} is higher than total money earned in ${activeMonthKey}.`,
      });
    }
    const threeDaysOut = now.getTime() + 3 * 86400_000;
    const soonRules = recurringRules.filter(
      (r) => r.nextDueDate && r.nextDueDate.getTime() >= now.getTime() && r.nextDueDate.getTime() <= threeDaysOut
    );
    if (soonRules.length > 0) {
      alerts.push({
        level: "info",
        message: `${soonRules.length} recurring ${soonRules.length === 1 ? "bill is" : "bills are"} due within the next 3 days.`,
      });
    }

    // 11. Filtered earnings list for Project Earnings tab
    const filteredEarnings = filterByMonth
      ? earningFeed.filter((e) => toMonthKey(e.date) === activeMonthKey)
      : earningFeed;

    return jsonOk({
      transactions: filteredTx,
      recurringRules,
      settings,
      autoCreatedCount,
      alerts,
      summary: {
        activeMonth: activeMonthKey,
        filterByMonth,
        totalEarnedAll: totalEarnedAll.toFixed(2),
        paymentsEarnedAll: paymentsEarnedAll.toFixed(2),
        manualIncomeAll: manualIncomeAll.toFixed(2),
        earnedActiveMonth: earnedActiveMonth.toFixed(2),
        earnedPrevMonth: earnedPrevMonth.toFixed(2),
        personalIncomeAll: personalIncomeAll.toFixed(2),
        personalIncomeActiveMonth: extraActiveMonth.toFixed(2),
        spentAll: spentAll.toFixed(2),
        spentActiveMonth: spentActiveMonth.toFixed(2),
        spentPrevMonth: spentPrevMonth.toFixed(2),
        remainingAll: totalInflowAll.minus(spentAll).toFixed(2),
        remainingActiveMonth: totalInflowActiveMonth.minus(spentActiveMonth).toFixed(2),
        pendingFromInvoices: pendingFromInvoices.toFixed(2),
        overdueInvoiceCount: overdueCount,
        completedPaymentsCount: completedPayments.length,
        savingsRateAll: totalInflowAll.gt(0)
          ? Number(totalInflowAll.minus(spentAll).div(totalInflowAll).mul(100).toFixed(1))
          : 0,
        savingsRateActiveMonth: totalInflowActiveMonth.gt(0)
          ? Number(totalInflowActiveMonth.minus(spentActiveMonth).div(totalInflowActiveMonth).mul(100).toFixed(1))
          : 0,
      },
      monthlyTrend,
      earningsFeed: filteredEarnings.slice(0, 60),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = createSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const amt = new Decimal(input.amount);
    if (!amt.isFinite() || amt.lte(0)) {
      return jsonError("Amount must be greater than zero", 400);
    }

    const txDate = new Date(input.txDate);
    const isRecurring = Boolean(input.isRecurring && input.recurrence);
    const nextDueDate = isRecurring
      ? input.nextDueDate
        ? new Date(input.nextDueDate)
        : advanceDate(txDate, input.recurrence!)
      : null;

    const [created] = await db
      .insert(schema.personalTransactions)
      .values({
        businessId: business.id,
        type: input.type,
        category: input.category.trim(),
        title: input.title.trim(),
        amount: amt.toFixed(4),
        currency: input.currency.trim().toUpperCase(),
        paymentMethod: input.paymentMethod?.trim() || null,
        txDate,
        notes: input.notes?.trim() || null,
        tags: input.tags?.trim() || null,
        isRecurring,
        recurrence: isRecurring ? input.recurrence! : null,
        nextDueDate,
        autoGenerated: false,
      })
      .returning();

    return jsonOk({ transaction: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const input = patchSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (input.type !== undefined) updates.type = input.type;
    if (input.category !== undefined) updates.category = input.category.trim();
    if (input.title !== undefined) updates.title = input.title.trim();
    if (input.amount !== undefined) {
      const amt = new Decimal(input.amount);
      if (!amt.isFinite() || amt.lte(0)) {
        return jsonError("Amount must be greater than zero", 400);
      }
      updates.amount = amt.toFixed(4);
    }
    if (input.currency !== undefined) updates.currency = input.currency.trim().toUpperCase();
    if (input.paymentMethod !== undefined) updates.paymentMethod = input.paymentMethod?.trim() || null;
    if (input.txDate !== undefined) updates.txDate = new Date(input.txDate);
    if (input.notes !== undefined) updates.notes = input.notes?.trim() || null;
    if (input.tags !== undefined) updates.tags = input.tags?.trim() || null;
    if (input.isRecurring !== undefined) {
      updates.isRecurring = input.isRecurring;
      if (!input.isRecurring) {
        updates.recurrence = null;
        updates.nextDueDate = null;
      }
    }
    if (input.recurrence !== undefined && input.isRecurring !== false) {
      updates.recurrence = input.recurrence;
    }
    if (input.nextDueDate !== undefined && input.isRecurring !== false) {
      updates.nextDueDate = input.nextDueDate ? new Date(input.nextDueDate) : null;
    }

    const [updated] = await db
      .update(schema.personalTransactions)
      .set(updates)
      .where(
        and(
          eq(schema.personalTransactions.id, input.id),
          eq(schema.personalTransactions.businessId, business.id)
        )
      )
      .returning();

    if (!updated) return jsonError("Transaction not found", 404);
    return jsonOk({ transaction: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const input = settingsSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const monthlyBudget =
      input.monthlyBudget !== undefined ? new Decimal(input.monthlyBudget || 0) : undefined;
    if (monthlyBudget && (!monthlyBudget.isFinite() || monthlyBudget.lt(0))) {
      return jsonError("Monthly budget cannot be negative", 400);
    }

    const savingsTargetPct =
      input.savingsTargetPct !== undefined ? new Decimal(input.savingsTargetPct || 0) : undefined;
    if (savingsTargetPct && (!savingsTargetPct.isFinite() || savingsTargetPct.lt(0) || savingsTargetPct.gt(100))) {
      return jsonError("Savings target must be between 0 and 100", 400);
    }

    const [existing] = await db
      .select()
      .from(schema.personalTrackerSettings)
      .where(eq(schema.personalTrackerSettings.businessId, business.id))
      .limit(1);

    const nextValues = {
      monthlyBudget: monthlyBudget
        ? monthlyBudget.toFixed(4)
        : existing?.monthlyBudget ?? "0",
      savingsTargetPct: savingsTargetPct
        ? savingsTargetPct.toFixed(2)
        : existing?.savingsTargetPct ?? "30",
      includeManualIncome:
        input.includeManualIncome !== undefined
          ? input.includeManualIncome
          : existing?.includeManualIncome ?? true,
      autoRunRecurring:
        input.autoRunRecurring !== undefined
          ? input.autoRunRecurring
          : existing?.autoRunRecurring ?? true,
      updatedAt: new Date(),
    };

    if (existing) {
      await db
        .update(schema.personalTrackerSettings)
        .set(nextValues)
        .where(eq(schema.personalTrackerSettings.businessId, business.id));
    } else {
      await db.insert(schema.personalTrackerSettings).values({
        businessId: business.id,
        ...nextValues,
      });
    }

    return jsonOk({
      settings: {
        monthlyBudget: Number(nextValues.monthlyBudget),
        savingsTargetPct: Number(nextValues.savingsTargetPct),
        includeManualIncome: nextValues.includeManualIncome,
        autoRunRecurring: nextValues.autoRunRecurring,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    const idsParam = url.searchParams.get("ids");
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonError("businessId is required", 400);

    const ids = idsParam
      ? idsParam.split(",").map((x) => x.trim()).filter(Boolean)
      : id
        ? [id]
        : [];
    if (ids.length === 0) return jsonError("id or ids is required", 400);

    const { business } = await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    await db
      .delete(schema.personalTransactions)
      .where(
        and(
          inArray(schema.personalTransactions.id, ids),
          eq(schema.personalTransactions.businessId, business.id)
        )
      );

    return jsonOk({ deleted: true, count: ids.length });
  } catch (err) {
    return handleApiError(err);
  }
}
