import { and, eq } from "drizzle-orm";
import Decimal from "decimal.js";
import { getDb, schema } from "@/db";
import { hashToken } from "@/lib/crypto";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const tokenHash = hashToken(token);
    const db = getDb();

    // Check invoice share link first
    const [invoice] = await db
      .select()
      .from(schema.invoices)
      .where(eq(schema.invoices.shareTokenHash, tokenHash))
      .limit(1);

    if (invoice) {
      if (invoice.status === "sent") {
        await db
          .update(schema.invoices)
          .set({ status: "viewed", viewedAt: new Date() })
          .where(eq(schema.invoices.id, invoice.id));
      }
      const [business] = await db
        .select({
          name: schema.businesses.name,
          email: schema.businesses.email,
          phone: schema.businesses.phone,
          website: schema.businesses.website,
          defaultPaymentInstructions: schema.businesses.defaultPaymentInstructions,
        })
        .from(schema.businesses)
        .where(eq(schema.businesses.id, invoice.businessId))
        .limit(1);
      const [client] = await db
        .select({ name: schema.clients.name, companyName: schema.clients.companyName })
        .from(schema.clients)
        .where(eq(schema.clients.id, invoice.clientId))
        .limit(1);
      const items = await db
        .select()
        .from(schema.invoiceItems)
        .where(eq(schema.invoiceItems.invoiceId, invoice.id));

      return jsonOk({ type: "invoice", invoice, business, client, items });
    }

    // Check estimate share link
    const [estimate] = await db
      .select()
      .from(schema.estimates)
      .where(eq(schema.estimates.shareTokenHash, tokenHash))
      .limit(1);

    if (estimate) {
      if (estimate.status === "sent") {
        await db
          .update(schema.estimates)
          .set({ status: "viewed" })
          .where(eq(schema.estimates.id, estimate.id));
      }
      const [business] = await db
        .select({ name: schema.businesses.name, email: schema.businesses.email })
        .from(schema.businesses)
        .where(eq(schema.businesses.id, estimate.businessId))
        .limit(1);
      const items = await db
        .select()
        .from(schema.estimateItems)
        .where(eq(schema.estimateItems.estimateId, estimate.id));

      return jsonOk({ type: "estimate", estimate, business, items });
    }

    return jsonError("Invalid or expired portal link", 404);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const body = (await req.json()) as {
      action?: "accept_estimate" | "reject_estimate" | "submit_payment";
      amount?: string | number;
      paymentMethod?: string;
      referenceNumber?: string;
      notes?: string;
    };
    const tokenHash = hashToken(token);
    const db = getDb();

    if (body.action === "submit_payment") {
      const [invoice] = await db
        .select()
        .from(schema.invoices)
        .where(eq(schema.invoices.shareTokenHash, tokenHash))
        .limit(1);

      if (!invoice) return jsonError("Invoice not found", 404);
      if (["void", "cancelled", "paid"].includes(invoice.status)) {
        return jsonError(`Invoice cannot accept payments in status '${invoice.status}'`, 400);
      }

      const amt = new Decimal(body.amount ?? 0);
      if (!amt.isFinite() || amt.lte(0)) {
        return jsonError("Payment amount must be greater than zero", 400);
      }
      const due = new Decimal(invoice.balanceDue);
      if (amt.gt(due)) {
        return jsonError(
          `Payment amount (${amt.toFixed(2)}) exceeds remaining balance due (${due.toFixed(2)})`,
          400
        );
      }

      const ref = (body.referenceNumber || "").trim();
      if (!ref) return jsonError("Transaction / UTR reference number is required", 400);

      const [dup] = await db
        .select()
        .from(schema.payments)
        .where(
          and(
            eq(schema.payments.businessId, invoice.businessId),
            eq(schema.payments.invoiceId, invoice.id),
            eq(schema.payments.referenceNumber, ref)
          )
        )
        .limit(1);
      if (dup) return jsonOk({ payment: dup, duplicate: true }, 200);

      const [business] = await db
        .select({ userId: schema.businesses.userId })
        .from(schema.businesses)
        .where(eq(schema.businesses.id, invoice.businessId))
        .limit(1);
      const [client] = await db
        .select({ name: schema.clients.name, companyName: schema.clients.companyName })
        .from(schema.clients)
        .where(eq(schema.clients.id, invoice.clientId))
        .limit(1);

      const method = (body.paymentMethod || "UPI").trim().slice(0, 64);
      const [payment] = await db
        .insert(schema.payments)
        .values({
          businessId: invoice.businessId,
          clientId: invoice.clientId,
          invoiceId: invoice.id,
          amount: amt.toFixed(4),
          currency: invoice.currency,
          paymentMethod: method,
          provider: "manual",
          referenceNumber: ref.slice(0, 120),
          status: "pending_verification",
          paidAt: new Date(),
          notes: body.notes?.trim().slice(0, 500) || null,
          verifiedViaWebhook: false,
        })
        .returning();

      if (business) {
        await db.insert(schema.notifications).values({
          userId: business.userId,
          type: "payment_submitted",
          title: `Payment submitted for ${invoice.invoiceNumber}`,
          message: `${client?.companyName || client?.name || "Client"} submitted ${invoice.currency} ${amt.toFixed(2)} via ${method} (Ref: ${ref}). Please verify and confirm receipt.`,
          linkUrl: "/app/payments",
        });
      }

      return jsonOk({ payment }, 201);
    }

    const [estimate] = await db
      .select()
      .from(schema.estimates)
      .where(eq(schema.estimates.shareTokenHash, tokenHash))
      .limit(1);

    if (!estimate) return jsonError("Estimate not found", 404);
    if (!["sent", "viewed", "draft"].includes(estimate.status)) {
      return jsonError(`Estimate cannot be updated from status '${estimate.status}'`, 400);
    }

    const nextStatus = body.action === "reject_estimate" ? "rejected" : "accepted";
    const [updated] = await db
      .update(schema.estimates)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(eq(schema.estimates.id, estimate.id))
      .returning();

    return jsonOk({ estimate: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
