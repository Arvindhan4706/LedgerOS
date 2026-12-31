import { and, desc, eq, gte, lte } from "drizzle-orm";
import Decimal from "decimal.js";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonError("businessId is required", 400);

    const { business } = await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    const fromParam = url.searchParams.get("from");
    const toParam = url.searchParams.get("to");
    const now = new Date();
    const fromDate = fromParam ? new Date(fromParam) : new Date(now.getFullYear(), now.getMonth() - 11, 1);
    const toDate = toParam ? new Date(toParam) : now;

    const [invList, expList, incList, clientList, payList] = await Promise.all([
      db
        .select({
          id: schema.invoices.id,
          invoiceNumber: schema.invoices.invoiceNumber,
          clientId: schema.invoices.clientId,
          status: schema.invoices.status,
          issueDate: schema.invoices.issueDate,
          dueDate: schema.invoices.dueDate,
          currency: schema.invoices.currency,
          grandTotal: schema.invoices.grandTotal,
          amountPaid: schema.invoices.amountPaid,
          balanceDue: schema.invoices.balanceDue,
        })
        .from(schema.invoices)
        .where(
          and(
            eq(schema.invoices.businessId, business.id),
            gte(schema.invoices.issueDate, fromDate),
            lte(schema.invoices.issueDate, toDate)
          )
        )
        .orderBy(desc(schema.invoices.issueDate)),
      db
        .select({
          amount: schema.expenses.amount,
          categoryName: schema.expenses.categoryName,
          expenseDate: schema.expenses.expenseDate,
        })
        .from(schema.expenses)
        .where(
          and(
            eq(schema.expenses.businessId, business.id),
            gte(schema.expenses.expenseDate, fromDate),
            lte(schema.expenses.expenseDate, toDate)
          )
        ),
      db
        .select({
          amount: schema.incomeEntries.amount,
          receivedAt: schema.incomeEntries.receivedAt,
        })
        .from(schema.incomeEntries)
        .where(
          and(
            eq(schema.incomeEntries.businessId, business.id),
            gte(schema.incomeEntries.receivedAt, fromDate),
            lte(schema.incomeEntries.receivedAt, toDate)
          )
        )
        .orderBy(desc(schema.incomeEntries.receivedAt)),
      db
        .select({
          id: schema.clients.id,
          name: schema.clients.name,
          companyName: schema.clients.companyName,
        })
        .from(schema.clients)
        .where(eq(schema.clients.businessId, business.id)),
      db
        .select({
          id: schema.payments.id,
          invoiceId: schema.payments.invoiceId,
          paymentMethod: schema.payments.paymentMethod,
          amount: schema.payments.amount,
          currency: schema.payments.currency,
          paidAt: schema.payments.paidAt,
        })
        .from(schema.payments)
        .where(eq(schema.payments.businessId, business.id))
        .orderBy(desc(schema.payments.paidAt))
        .limit(20),
    ]);

    const currency = business.defaultCurrency || "";
    const clientMap = new Map(clientList.map((c) => [c.id, c.companyName || c.name]));

    let totalInvoiced = new Decimal(0);
    let totalPaidInvoices = new Decimal(0);
    let totalOutstanding = new Decimal(0);
    let totalOverdue = new Decimal(0);
    let paidCount = 0;
    let unpaidCount = 0;
    let overdueCount = 0;

    const monthlyMap = new Map<string, { month: string; income: Decimal; expenses: Decimal }>();
    const getBucket = (d: Date) => {
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      let b = monthlyMap.get(key);
      if (!b) {
        b = { month: key, income: new Decimal(0), expenses: new Decimal(0) };
        monthlyMap.set(key, b);
      }
      return b;
    };

    for (const inv of invList) {
      if (["cancelled", "void", "draft"].includes(inv.status)) continue;
      totalInvoiced = totalInvoiced.plus(inv.grandTotal);
      totalPaidInvoices = totalPaidInvoices.plus(inv.amountPaid);
      totalOutstanding = totalOutstanding.plus(inv.balanceDue);
      if (inv.status === "paid") paidCount += 1;
      if (Number(inv.balanceDue) > 0) {
        unpaidCount += 1;
        if (inv.status === "overdue" || new Date(inv.dueDate) < now) {
          totalOverdue = totalOverdue.plus(inv.balanceDue);
          overdueCount += 1;
        }
      }
    }

    let totalIncome = new Decimal(0);
    for (const inc of incList) {
      const amt = new Decimal(inc.amount);
      totalIncome = totalIncome.plus(amt);
      const b = getBucket(new Date(inc.receivedAt));
      b.income = b.income.plus(amt);
    }

    let totalExpenses = new Decimal(0);
    const expenseByCategory = new Map<string, Decimal>();
    for (const exp of expList) {
      const amt = new Decimal(exp.amount);
      totalExpenses = totalExpenses.plus(amt);
      const cat = exp.categoryName || "Uncategorized";
      expenseByCategory.set(cat, (expenseByCategory.get(cat) ?? new Decimal(0)).plus(amt));
      const b = getBucket(new Date(exp.expenseDate));
      b.expenses = b.expenses.plus(amt);
    }

    const netProfit = totalIncome.minus(totalExpenses);

    // Calendar Events (Due Dates + Payments)
    // Dates are returned as raw ISO timestamps so the client can format them
    // in the viewer's local timezone (server timezone ≠ user timezone).
    const calendarEvents = [
      ...invList.map((inv) => ({
        id: `due-${inv.id}`,
        date: inv.dueDate instanceof Date ? inv.dueDate.toISOString() : String(inv.dueDate),
        type: Number(inv.balanceDue) > 0 && new Date(inv.dueDate) < now ? "overdue" : "due_date",
        title: `${inv.invoiceNumber} — ${clientMap.get(inv.clientId) || "Client"}`,
        amount: inv.balanceDue,
        currency: inv.currency,
        href: `/app/invoices/${inv.id}`,
      })),
      ...payList.slice(0, 20).map((p) => ({
        id: `pay-${p.id}`,
        date: p.paidAt instanceof Date ? p.paidAt.toISOString() : String(p.paidAt),
        type: "payment",
        title: `Payment (${p.paymentMethod})`,
        amount: p.amount,
        currency: p.currency,
        href: p.invoiceId ? `/app/invoices/${p.invoiceId}` : "/app/payments",
      })),
    ].sort((a, b) => a.date.localeCompare(b.date));

    return jsonOk({
      currency,
      kpis: {
        totalIncome: totalIncome.toFixed(2),
        totalExpenses: totalExpenses.toFixed(2),
        netProfit: netProfit.toFixed(2),
        totalInvoiced: totalInvoiced.toFixed(2),
        totalCollected: totalPaidInvoices.toFixed(2),
        outstandingPayments: totalOutstanding.toFixed(2),
        overdueAmount: totalOverdue.toFixed(2),
        paidCount,
        unpaidCount,
        overdueCount,
        totalClients: clientList.length,
      },
      monthlySeries: Array.from(monthlyMap.values())
        .sort((a, b) => a.month.localeCompare(b.month))
        .map((m) => ({
          month: m.month,
          income: m.income.toFixed(2),
          expenses: m.expenses.toFixed(2),
        })),
      expenseCategories: Array.from(expenseByCategory.entries()).map(([category, amount]) => ({
        category,
        amount: amount.toFixed(2),
      })),
      recentInvoices: invList.slice(0, 8).map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        clientName: clientMap.get(inv.clientId) || "Client",
        dueDate: inv.dueDate,
        grandTotal: inv.grandTotal,
        balanceDue: inv.balanceDue,
        currency: inv.currency,
        status: inv.status,
      })),
      recentPayments: payList.slice(0, 8),
      calendarEvents,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
