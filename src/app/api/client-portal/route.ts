import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireClientPortalAccess } from "@/lib/auth";
import { generateFinancialPdf } from "@/lib/pdf";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

export async function GET(req: Request) {
  try {
    const { user, client, business } = await requireClientPortalAccess();
    const db = await ensureDbReady();

    const url = new URL(req.url);
    const pdfInvoiceId = url.searchParams.get("pdfInvoiceId");

    // Client-scoped PDF download (only invoices belonging to this client)
    if (pdfInvoiceId) {
      const [invoice] = await db
        .select()
        .from(schema.invoices)
        .where(
          and(
            eq(schema.invoices.id, pdfInvoiceId),
            eq(schema.invoices.clientId, client.id),
            eq(schema.invoices.businessId, business.id)
          )
        )
        .limit(1);

      if (!invoice) return jsonError("Invoice not found", 404);

      const items = await db
        .select()
        .from(schema.invoiceItems)
        .where(eq(schema.invoiceItems.invoiceId, invoice.id));

      const pdfBytes = await generateFinancialPdf({
        docType: "INVOICE",
        docNumber: invoice.invoiceNumber,
        status: invoice.status,
        issueDate: new Date(invoice.issueDate).toISOString().slice(0, 10),
        dueDate: new Date(invoice.dueDate).toISOString().slice(0, 10),
        currency: invoice.currency,
        business: {
          name: business.name,
          email: business.email,
          phone: business.phone,
          address: business.address,
          taxId: business.taxRegistrationNumber,
        },
        client: {
          name: client.name,
          companyName: client.companyName,
          email: client.email,
          address: client.address,
          taxId: client.taxId,
        },
        items: items.map((i) => ({
          description: i.description,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          taxRate: i.taxRate,
          lineTotal: i.lineTotal,
        })),
        subtotal: invoice.subtotal,
        discountTotal: invoice.discountTotal,
        taxTotal: invoice.taxTotal,
        grandTotal: invoice.grandTotal,
        amountPaid: invoice.amountPaid,
        balanceDue: invoice.balanceDue,
        notes: invoice.notes,
        terms: invoice.terms,
        paymentInstructions: invoice.paymentInstructions,
        template: {
          primaryColor: business.brandColor,
          footerText: business.defaultInvoiceFooter,
        },
      });

      return new Response(Buffer.from(pdfBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${invoice.invoiceNumber}.pdf"`,
        },
      });
    }

    const [projects, invoices, estimates, payments, notifications] = await Promise.all([
      db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.clientId, client.id))
        .orderBy(desc(schema.projects.createdAt)),
      db
        .select()
        .from(schema.invoices)
        .where(eq(schema.invoices.clientId, client.id))
        .orderBy(desc(schema.invoices.issueDate)),
      db
        .select()
        .from(schema.estimates)
        .where(eq(schema.estimates.clientId, client.id))
        .orderBy(desc(schema.estimates.issueDate)),
      db
        .select()
        .from(schema.payments)
        .where(eq(schema.payments.clientId, client.id))
        .orderBy(desc(schema.payments.paidAt)),
      db
        .select()
        .from(schema.notifications)
        .where(eq(schema.notifications.userId, user.id))
        .orderBy(desc(schema.notifications.createdAt))
        .limit(30),
    ]);

    return jsonOk({
      user: { id: user.id, email: user.email, fullName: user.fullName },
      client,
      freelancer: {
        name: business.name,
        email: business.email,
        phone: business.phone,
        brandColor: business.brandColor,
      },
      projects,
      invoices,
      estimates,
      payments,
      notifications,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const clientActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("estimate_decision"),
    estimateId: z.string().uuid(),
    decision: z.enum(["accepted", "rejected"]),
  }),
  z.object({
    action: z.literal("update_profile"),
    fullName: z.string().min(1).max(200),
    phone: z.string().max(40).optional(),
    companyName: z.string().max(200).optional(),
    address: z.string().optional(),
  }),
]);

export async function POST(req: Request) {
  try {
    const { user, client, business } = await requireClientPortalAccess();
    const body = await req.json();
    const input = clientActionSchema.parse(body);
    const db = await ensureDbReady();

    if (input.action === "estimate_decision") {
      const [est] = await db
        .update(schema.estimates)
        .set({ status: input.decision, updatedAt: new Date() })
        .where(
          and(
            eq(schema.estimates.id, input.estimateId),
            eq(schema.estimates.clientId, client.id)
          )
        )
        .returning();
      if (!est) return jsonError("Estimate not found", 404);

      await db.insert(schema.notifications).values({
        userId: business.userId,
        businessId: business.id,
        type: "estimate_decision",
        title: `Estimate ${est.estimateNumber} ${input.decision}`,
        message: `${client.companyName || client.name} ${input.decision} estimate ${est.estimateNumber}.`,
        linkUrl: "/app/estimates",
      });

      return jsonOk({ estimate: est });
    }

    await db.transaction(async (tx) => {
      await tx
        .update(schema.users)
        .set({ fullName: input.fullName.trim(), updatedAt: new Date() })
        .where(eq(schema.users.id, user.id));
      await tx
        .update(schema.clients)
        .set({
          name: input.fullName.trim(),
          phone: input.phone ?? client.phone,
          companyName: input.companyName ?? client.companyName,
          address: input.address ?? client.address,
          updatedAt: new Date(),
        })
        .where(eq(schema.clients.id, client.id));
    });

    return jsonOk({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
