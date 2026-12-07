import { and, eq, inArray } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { getAuthContext } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { formatMoney } from "@/lib/finance";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

export async function GET(req: Request) {
  try {
    const cronSecret = process.env.CRON_SECRET?.trim();
    const authHeader = req.headers.get("authorization");
    const isCronAuthorized = cronSecret && authHeader === `Bearer ${cronSecret}`;

    if (!isCronAuthorized) {
      const ctx = await getAuthContext();
      if (!ctx || ctx.user.role !== "owner") {
        return jsonError("Unauthorized", 401);
      }
    }

    const db = await ensureDbReady();
    const now = new Date();
    const threeDaysFromNow = new Date(now.getTime() + 3 * 86400000);

    const openInvoices = await db
      .select({
        invoice: schema.invoices,
        client: schema.clients,
        business: schema.businesses,
      })
      .from(schema.invoices)
      .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
      .innerJoin(schema.businesses, eq(schema.invoices.businessId, schema.businesses.id))
      .where(inArray(schema.invoices.status, ["sent", "viewed", "partially_paid", "overdue"]));

    const reminded: Array<{ invoiceId: string; invoiceNumber: string; email: string; status: string }> = [];

    for (const row of openInvoices) {
      if (Number(row.invoice.balanceDue) <= 0 || !row.client.email) continue;
      const due = new Date(row.invoice.dueDate);
      const isOverdue = due < now;
      const isDueSoon = !isOverdue && due <= threeDaysFromNow;
      if (!isOverdue && !isDueSoon) continue;

      if (isOverdue && row.invoice.status !== "overdue") {
        await db
          .update(schema.invoices)
          .set({ status: "overdue", updatedAt: now })
          .where(and(eq(schema.invoices.id, row.invoice.id)));
      }

      const emailRes = await sendEmail(
        {
          businessId: row.business.id,
          to: row.client.email,
          subject: isOverdue
            ? `Overdue Invoice Reminder: ${row.invoice.invoiceNumber} from ${row.business.name}`
            : `Upcoming Invoice Due: ${row.invoice.invoiceNumber} from ${row.business.name}`,
          html: `<p>Hi ${row.client.name},</p><p>This is a friendly reminder regarding invoice <strong>${row.invoice.invoiceNumber}</strong> for <strong>${formatMoney(row.invoice.balanceDue, row.invoice.currency)}</strong> (due ${due.toISOString().slice(0, 10)}).</p>${row.invoice.paymentLinkUrl ? `<p><a href="${row.invoice.paymentLinkUrl}">View &amp; Pay Invoice</a></p>` : ""}<p>Best regards,<br/>${row.business.name}</p>`,
        },
        db
      );

      reminded.push({
        invoiceId: row.invoice.id,
        invoiceNumber: row.invoice.invoiceNumber,
        email: row.client.email,
        status: emailRes.status,
      });
    }

    return jsonOk({ checked: openInvoices.length, reminded });
  } catch (err) {
    return handleApiError(err);
  }
}
