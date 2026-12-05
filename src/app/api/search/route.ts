import { and, eq, ilike, or } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/api";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    const q = url.searchParams.get("q")?.trim();
    if (!businessId || !q) return jsonOk({ results: [] });

    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();
    const pattern = `%${q}%`;

    const [invs, clis, ests, exps] = await Promise.all([
      db
        .select({ id: schema.invoices.id, label: schema.invoices.invoiceNumber, sub: schema.invoices.title })
        .from(schema.invoices)
        .where(
          and(
            eq(schema.invoices.businessId, businessId),
            or(ilike(schema.invoices.invoiceNumber, pattern), ilike(schema.invoices.title, pattern))
          )
        )
        .limit(5),
      db
        .select({ id: schema.clients.id, label: schema.clients.name, sub: schema.clients.companyName })
        .from(schema.clients)
        .where(
          and(
            eq(schema.clients.businessId, businessId),
            or(ilike(schema.clients.name, pattern), ilike(schema.clients.companyName, pattern))
          )
        )
        .limit(5),
      db
        .select({ id: schema.estimates.id, label: schema.estimates.estimateNumber, sub: schema.estimates.title })
        .from(schema.estimates)
        .where(
          and(
            eq(schema.estimates.businessId, businessId),
            or(ilike(schema.estimates.estimateNumber, pattern), ilike(schema.estimates.title, pattern))
          )
        )
        .limit(5),
      db
        .select({ id: schema.expenses.id, label: schema.expenses.description, sub: schema.expenses.vendor })
        .from(schema.expenses)
        .where(
          and(
            eq(schema.expenses.businessId, businessId),
            or(ilike(schema.expenses.description, pattern), ilike(schema.expenses.vendor, pattern))
          )
        )
        .limit(5),
    ]);

    const results = [
      ...invs.map((r) => ({ type: "invoice", id: r.id, title: r.label, subtitle: r.sub, href: `/app/invoices/${r.id}` })),
      ...clis.map((r) => ({ type: "client", id: r.id, title: r.sub || r.label, subtitle: r.label, href: `/app/clients/${r.id}` })),
      ...ests.map((r) => ({ type: "estimate", id: r.id, title: r.label, subtitle: r.sub, href: `/app/estimates` })),
      ...exps.map((r) => ({ type: "expense", id: r.id, title: r.label, subtitle: r.sub, href: `/app/expenses` })),
    ];

    return jsonOk({ results });
  } catch (err) {
    return handleApiError(err);
  }
}
