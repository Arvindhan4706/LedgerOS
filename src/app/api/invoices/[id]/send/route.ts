import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { generateToken, hashToken } from "@/lib/crypto";
import { sendEmail } from "@/lib/email";
import { formatMoney } from "@/lib/finance";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import { toDateKey } from "@/lib/date";

const sendSchema = z.object({
  businessId: z.string().uuid(),
  toEmail: z.string().email().optional(),
  message: z.string().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const input = sendSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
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

    const [clientUser] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.clientId, invoice.clientId))
      .limit(1);

    const recipient = input.toEmail || client?.email;
    if (!recipient && !clientUser) {
      return jsonError("Client email address or portal account is required to send invoice", 400);
    }

    const rawShareToken = generateToken(24);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const shareUrl = `${appUrl}/portal/invoice/${rawShareToken}`;

    const emailResult = recipient
      ? await sendEmail(
          {
            businessId: business.id,
            to: recipient,
            subject: `Invoice ${invoice.invoiceNumber} from ${business.name}`,
            html: `
          <p>Hello ${client?.name || ""},</p>
          <p>${input.message || `Please find your invoice ${invoice.invoiceNumber} for ${formatMoney(invoice.grandTotal, invoice.currency)}.`}</p>
          <p>Due Date: ${toDateKey(invoice.dueDate)}</p>
          <p><a href="${shareUrl}">View & Pay Invoice Online</a></p>
        `,
          },
          db
        )
      : { sent: false, reason: "no_email_in_app_only" };

    if (clientUser) {
      await db.insert(schema.notifications).values({
        userId: clientUser.id,
        type: "invoice_sent",
        title: `New Invoice ${invoice.invoiceNumber}`,
        message: `You received invoice ${invoice.invoiceNumber} for ${formatMoney(invoice.grandTotal, invoice.currency)} (Due ${toDateKey(invoice.dueDate)}).`,
        linkUrl: "/client/invoices",
      });
    }

    const nextStatus = invoice.status === "draft" ? "sent" : invoice.status;
    await db
      .update(schema.invoices)
      .set({
        status: nextStatus,
        sentAt: invoice.sentAt ?? new Date(),
        shareTokenHash: hashToken(rawShareToken),
        paymentLinkUrl: shareUrl,
        updatedAt: new Date(),
      })
      .where(eq(schema.invoices.id, invoice.id));

    return jsonOk({
      status: nextStatus,
      shareUrl,
      emailDelivery: emailResult,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
