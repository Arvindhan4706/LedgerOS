import { z } from "zod";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const restoreSchema = z.object({
  businessId: z.string().uuid(),
  confirmRestore: z.literal("RESTORE_BUSINESS_DATA"),
  backup: z.object({
    version: z.enum(["1.0", "1.1"]),
    clients: z.array(z.record(z.any())).default([]),
    projects: z.array(z.record(z.any())).default([]),
    invoices: z.array(z.record(z.any())).default([]),
    invoiceItems: z.array(z.record(z.any())).default([]),
    estimates: z.array(z.record(z.any())).default([]),
    estimateItems: z.array(z.record(z.any())).default([]),
    payments: z.array(z.record(z.any())).default([]),
    income: z.array(z.record(z.any())).default([]),
    expenses: z.array(z.record(z.any())).default([]),
    products: z.array(z.record(z.any())).default([]),
  }),
});

export async function POST(req: Request) {
  try {
    const raw = await req.text();
    if (raw.length > 10 * 1024 * 1024) {
      return jsonError("Backup payload exceeds 10MB limit", 413);
    }
    const body = JSON.parse(raw);
    const input = restoreSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const b = input.backup;
    const summary = await db.transaction(async (tx) => {
      let restoredClients = 0;
      let restoredProjects = 0;
      let restoredInvoices = 0;
      let restoredExpenses = 0;
      let skippedConflicts = 0;

      for (const c of b.clients) {
        if (!c.id || !c.name) continue;
        const inserted = await tx
          .insert(schema.clients)
          .values({
            id: String(c.id),
            businessId: business.id,
            name: String(c.name),
            companyName: c.companyName ? String(c.companyName) : null,
            email: c.email ? String(c.email) : null,
            phone: c.phone ? String(c.phone) : null,
            address: c.address ? String(c.address) : null,
            taxId: c.taxId ? String(c.taxId) : null,
            currency: c.currency ? String(c.currency) : null,
            notes: c.notes ? String(c.notes) : null,
            portalEnabled: Boolean(c.portalEnabled ?? true),
            status: String(c.status || "active"),
          })
          .onConflictDoNothing()
          .returning();
        restoredClients += inserted.length;
        if (inserted.length === 0) skippedConflicts++;
      }

      for (const p of b.projects) {
        if (!p.id || !p.clientId || !p.name) continue;
        const inserted = await tx
          .insert(schema.projects)
          .values({
            id: String(p.id),
            businessId: business.id,
            clientId: String(p.clientId),
            name: String(p.name),
            description: p.description ? String(p.description) : null,
            status: String(p.status || "active"),
            progressPercent: Number(p.progressPercent || 0),
          })
          .onConflictDoNothing()
          .returning();
        restoredProjects += inserted.length;
        if (inserted.length === 0) skippedConflicts++;
      }

      for (const inv of b.invoices) {
        if (!inv.id || !inv.clientId || !inv.invoiceNumber || !inv.currency) continue;
        const inserted = await tx
          .insert(schema.invoices)
          .values({
            id: String(inv.id),
            businessId: business.id,
            clientId: String(inv.clientId),
            projectId: inv.projectId ? String(inv.projectId) : null,
            invoiceNumber: String(inv.invoiceNumber),
            title: inv.title ? String(inv.title) : null,
            status: String(inv.status || "draft"),
            issueDate: new Date(String(inv.issueDate || new Date().toISOString())),
            dueDate: new Date(String(inv.dueDate || new Date().toISOString())),
            currency: String(inv.currency),
            subtotal: String(inv.subtotal || "0"),
            discountTotal: String(inv.discountTotal || "0"),
            taxTotal: String(inv.taxTotal || "0"),
            grandTotal: String(inv.grandTotal || "0"),
            amountPaid: String(inv.amountPaid || "0"),
            balanceDue: String(inv.balanceDue || "0"),
          })
          .onConflictDoNothing()
          .returning();
        restoredInvoices += inserted.length;
        if (inserted.length === 0) skippedConflicts++;
      }

      for (const ex of b.expenses) {
        if (!ex.id || !ex.description || !ex.amount || !ex.currency) continue;
        const inserted = await tx
          .insert(schema.expenses)
          .values({
            id: String(ex.id),
            businessId: business.id,
            categoryName: ex.categoryName ? String(ex.categoryName) : null,
            vendor: ex.vendor ? String(ex.vendor) : null,
            description: String(ex.description),
            amount: String(ex.amount),
            currency: String(ex.currency),
            expenseDate: new Date(String(ex.expenseDate || new Date().toISOString())),
            isTaxDeductible: Boolean(ex.isTaxDeductible ?? false),
          })
          .onConflictDoNothing()
          .returning();
        restoredExpenses += inserted.length;
        if (inserted.length === 0) skippedConflicts++;
      }

      return {
        conflictPolicy: "skip_existing_on_conflict",
        restoredClients,
        restoredProjects,
        restoredInvoices,
        restoredExpenses,
        skippedConflicts,
      };
    });

    return jsonOk({ ok: true, summary });
  } catch (err) {
    return handleApiError(err);
  }
}
