import { and, eq, lte } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { generateToken, hashToken } from "@/lib/crypto";
import { computeInvoiceTotals, formatInvoiceNumber, type LineItemInput } from "@/lib/finance";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

function computeNextRunDate(current: Date, frequency: string): Date {
  const next = new Date(current.getTime());
  if (frequency === "weekly") next.setUTCDate(next.getUTCDate() + 7);
  else if (frequency === "quarterly") next.setUTCMonth(next.getUTCMonth() + 3);
  else if (frequency === "yearly") next.setUTCFullYear(next.getUTCFullYear() + 1);
  else next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { businessId?: string };
    const cronSecret = process.env.CRON_SECRET?.trim();
    const authHeader = req.headers.get("authorization");
    const isCronAuth = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);

    if (!isCronAuth) {
      if (!body.businessId) return jsonError("businessId or CRON_SECRET required", 401);
      await requireBusinessAccess(body.businessId);
    }

    const db = await ensureDbReady();
    const now = new Date();
    const conditions = [
      eq(schema.recurringBillingSchedules.status, "active"),
      lte(schema.recurringBillingSchedules.nextRunAt, now),
    ];
    if (body.businessId) {
      conditions.push(eq(schema.recurringBillingSchedules.businessId, body.businessId));
    }

    const dueSchedules = await db
      .select()
      .from(schema.recurringBillingSchedules)
      .where(and(...conditions));

    const results: Array<{ scheduleId: string; status: string; invoiceId?: string }> = [];

    for (const sched of dueSchedules) {
      const idempotencyKey = `${sched.id}:${new Date(sched.nextRunAt).toISOString().slice(0, 10)}`;
      const [existingRun] = await db
        .select()
        .from(schema.recurringBillingRuns)
        .where(
          and(
            eq(schema.recurringBillingRuns.scheduleId, sched.id),
            eq(schema.recurringBillingRuns.idempotencyKey, idempotencyKey)
          )
        )
        .limit(1);

      if (existingRun) {
        results.push({ scheduleId: sched.id, status: "skipped_idempotent", invoiceId: existingRun.invoiceId ?? undefined });
        continue;
      }

      const [biz] = await db
        .select()
        .from(schema.businesses)
        .where(eq(schema.businesses.id, sched.businessId))
        .limit(1);
      if (!biz) continue;

      const items = sched.lineItemsTemplate as LineItemInput[];
      const totals = computeInvoiceTotals({ items });
      const issueDate = new Date();
      const dueDate = new Date(issueDate.getTime() + (biz.defaultPaymentTermsDays ?? 14) * 86400000);
      const shareToken = generateToken(24);
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

      const inv = await db.transaction(async (tx) => {
        const seq = biz.nextInvoiceSequence;
        const invoiceNumber = formatInvoiceNumber(biz.invoiceNumberFormat, biz.invoicePrefix, seq, issueDate);

        const [createdInv] = await tx
          .insert(schema.invoices)
          .values({
            businessId: biz.id,
            clientId: sched.clientId,
            invoiceNumber,
            title: sched.title,
            status: sched.autoSendEmail ? "sent" : "draft",
            issueDate,
            dueDate,
            currency: sched.currency,
            subtotal: totals.subtotal,
            discountTotal: totals.discountTotal,
            taxTotal: totals.taxTotal,
            grandTotal: totals.grandTotal,
            amountPaid: "0.0000",
            balanceDue: totals.grandTotal,
            notes: sched.notes,
            terms: sched.terms,
            paymentLinkUrl: `${appUrl}/portal/invoice/${shareToken}`,
            shareTokenHash: hashToken(shareToken),
            recurringScheduleId: sched.id,
          })
          .returning();

        await tx
          .update(schema.businesses)
          .set({ nextInvoiceSequence: seq + 1 })
          .where(eq(schema.businesses.id, biz.id));

        await tx.insert(schema.invoiceItems).values(
          items.map((it, idx) => ({
            invoiceId: createdInv!.id,
            description: it.description,
            quantity: String(it.quantity),
            unitPrice: String(it.unitPrice),
            taxRate: String(it.taxRate || "0"),
            lineSubtotal: totals.items[idx]!.lineSubtotal,
            lineTax: totals.items[idx]!.lineTax,
            lineTotal: totals.items[idx]!.lineTotal,
            sortOrder: idx,
          }))
        );

        const nextRun = computeNextRunDate(new Date(sched.nextRunAt), sched.frequency);
        const isCompleted = sched.endDate && nextRun > new Date(sched.endDate);

        await tx
          .update(schema.recurringBillingSchedules)
          .set({
            lastRunAt: issueDate,
            nextRunAt: nextRun,
            status: isCompleted ? "completed" : "active",
          })
          .where(eq(schema.recurringBillingSchedules.id, sched.id));

        await tx.insert(schema.recurringBillingRuns).values({
          scheduleId: sched.id,
          idempotencyKey,
          invoiceId: createdInv!.id,
          status: "succeeded",
        });

        return createdInv!;
      });

      results.push({ scheduleId: sched.id, status: "generated", invoiceId: inv.id });
    }

    return jsonOk({ processed: results.length, results });
  } catch (err) {
    return handleApiError(err);
  }
}
