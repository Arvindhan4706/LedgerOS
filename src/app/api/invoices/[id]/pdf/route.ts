import { and, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { generateFinancialPdf } from "@/lib/pdf";
import { handleApiError, jsonError } from "@/lib/api";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonError("businessId is required", 400);

    const { business } = await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    const [invoice] = await db
      .select()
      .from(schema.invoices)
      .where(and(eq(schema.invoices.id, id), eq(schema.invoices.businessId, business.id)))
      .limit(1);

    if (!invoice) return jsonError("Invoice not found", 404);

    const [client] = await db
      .select()
      .from(schema.clients)
      .where(eq(schema.clients.id, invoice.clientId))
      .limit(1);

    const items = await db
      .select()
      .from(schema.invoiceItems)
      .where(eq(schema.invoiceItems.invoiceId, invoice.id));

    const template = invoice.templateId
      ? (
          await db
            .select()
            .from(schema.invoiceTemplates)
            .where(eq(schema.invoiceTemplates.id, invoice.templateId))
            .limit(1)
        )[0] ?? null
      : null;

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
        name: client?.name || "Client",
        companyName: client?.companyName,
        email: client?.email,
        address: client?.address,
        taxId: client?.taxId,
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
      template: template
        ? {
            primaryColor: template.primaryColor,
            headerText: template.headerText,
            footerText: template.footerText || business.defaultInvoiceFooter,
          }
        : {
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
  } catch (err) {
    return handleApiError(err);
  }
}
