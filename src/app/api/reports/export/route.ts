import * as XLSX from "xlsx";
import { desc, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError } from "@/lib/api";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    const dataset = url.searchParams.get("dataset") || "invoices"; // invoices | expenses | clients | income
    const format = url.searchParams.get("format") || "csv";
    if (!businessId) return jsonError("businessId is required", 400);

    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    let rows: Record<string, unknown>[] = [];
    if (dataset === "invoices") {
      rows = await db
        .select({
          invoiceNumber: schema.invoices.invoiceNumber,
          status: schema.invoices.status,
          issueDate: schema.invoices.issueDate,
          dueDate: schema.invoices.dueDate,
          currency: schema.invoices.currency,
          subtotal: schema.invoices.subtotal,
          taxTotal: schema.invoices.taxTotal,
          grandTotal: schema.invoices.grandTotal,
          amountPaid: schema.invoices.amountPaid,
          balanceDue: schema.invoices.balanceDue,
        })
        .from(schema.invoices)
        .where(eq(schema.invoices.businessId, businessId))
        .orderBy(desc(schema.invoices.issueDate));
    } else if (dataset === "expenses") {
      rows = await db
        .select({
          expenseDate: schema.expenses.expenseDate,
          vendor: schema.expenses.vendor,
          categoryName: schema.expenses.categoryName,
          description: schema.expenses.description,
          currency: schema.expenses.currency,
          amount: schema.expenses.amount,
          isTaxDeductible: schema.expenses.isTaxDeductible,
        })
        .from(schema.expenses)
        .where(eq(schema.expenses.businessId, businessId))
        .orderBy(desc(schema.expenses.expenseDate));
    } else if (dataset === "clients") {
      rows = await db
        .select({
          name: schema.clients.name,
          companyName: schema.clients.companyName,
          email: schema.clients.email,
          phone: schema.clients.phone,
          currency: schema.clients.currency,
          taxId: schema.clients.taxId,
          status: schema.clients.status,
        })
        .from(schema.clients)
        .where(eq(schema.clients.businessId, businessId));
    } else {
      rows = await db
        .select({
          receivedAt: schema.incomeEntries.receivedAt,
          source: schema.incomeEntries.source,
          category: schema.incomeEntries.category,
          description: schema.incomeEntries.description,
          currency: schema.incomeEntries.currency,
          amount: schema.incomeEntries.amount,
        })
        .from(schema.incomeEntries)
        .where(eq(schema.incomeEntries.businessId, businessId))
        .orderBy(desc(schema.incomeEntries.receivedAt));
    }

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, dataset);

    if (format === "xlsx") {
      const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
      return new Response(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${dataset}-export.xlsx"`,
        },
      });
    }

    const csv = XLSX.utils.sheet_to_csv(ws);
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${dataset}-export.csv"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
