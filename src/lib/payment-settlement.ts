import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import Decimal from "decimal.js";
import { schema, type AppDatabase } from "@/db";

export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  secretOverride?: string;
}): boolean {
  const secret = params.secretOverride ?? process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!secret || !params.orderId || !params.paymentId || !params.signature) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest("hex");
  if (params.signature.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(params.signature), Buffer.from(expected));
}

export interface SettleGatewayPaymentInput {
  db: AppDatabase;
  businessId: string;
  invoiceId: string;
  amount: string | number;
  currency: string;
  provider: "razorpay" | "stripe";
  paymentMethod: string;
  referenceNumber: string;
  idempotencyKey: string;
  notes?: string;
}

/**
 * Atomically & idempotently records a cryptographically verified gateway payment,
 * updates invoice balances/status, posts to the income ledger, and notifies owner + client.
 */
export async function applyVerifiedGatewayPayment(input: SettleGatewayPaymentInput) {
  const { db } = input;
  const amt = new Decimal(input.amount);
  if (!amt.isFinite() || amt.lte(0)) {
    throw new Error("Invalid gateway payment amount");
  }

  // Idempotency check so webhook retries or verify+webhook races never double-credit
  const [existing] = await db
    .select()
    .from(schema.payments)
    .where(
      and(
        eq(schema.payments.businessId, input.businessId),
        eq(schema.payments.idempotencyKey, input.idempotencyKey)
      )
    )
    .limit(1);

  if (existing) {
    return { payment: existing, idempotentReplay: true };
  }

  const paidAt = new Date();
  const payment = await db.transaction(async (tx) => {
    const [inv] = await tx
      .select()
      .from(schema.invoices)
      .where(
        and(
          eq(schema.invoices.id, input.invoiceId),
          eq(schema.invoices.businessId, input.businessId)
        )
      )
      .limit(1);

    if (!inv) throw new Error("Invoice not found for gateway settlement");
    if (["void", "cancelled"].includes(inv.status)) {
      throw new Error(`Cannot settle payment on '${inv.status}' invoice`);
    }

    const currentDue = new Decimal(inv.balanceDue);
    const appliedAmt = Decimal.min(amt, currentDue.gt(0) ? currentDue : amt);
    const newPaid = new Decimal(inv.amountPaid).plus(appliedAmt);
    const newDue = Decimal.max(0, currentDue.minus(appliedAmt));
    const nextStatus = newDue.lte(0) ? "paid" : "partially_paid";

    await tx
      .update(schema.invoices)
      .set({
        amountPaid: newPaid.toFixed(4),
        balanceDue: newDue.toFixed(4),
        status: nextStatus,
        paidAt: nextStatus === "paid" ? paidAt : inv.paidAt,
        updatedAt: paidAt,
      })
      .where(eq(schema.invoices.id, inv.id));

    const [created] = await tx
      .insert(schema.payments)
      .values({
        businessId: input.businessId,
        clientId: inv.clientId,
        invoiceId: inv.id,
        amount: appliedAmt.toFixed(4),
        currency: input.currency.toUpperCase(),
        paymentMethod: input.paymentMethod,
        provider: input.provider,
        referenceNumber: input.referenceNumber,
        idempotencyKey: input.idempotencyKey,
        status: "completed",
        paidAt,
        notes: input.notes || `Auto-verified via ${input.provider}`,
        verifiedViaWebhook: true,
      })
      .returning();

    await tx.insert(schema.incomeEntries).values({
      businessId: input.businessId,
      source: input.provider === "razorpay" ? "Razorpay" : "Stripe",
      category: "Invoice Payment",
      description: `Auto-payment for ${inv.invoiceNumber}`,
      amount: appliedAmt.toFixed(4),
      currency: input.currency.toUpperCase(),
      receivedAt: paidAt,
      paymentId: created!.id,
    });

    const [business] = await tx
      .select({ userId: schema.businesses.userId, name: schema.businesses.name })
      .from(schema.businesses)
      .where(eq(schema.businesses.id, input.businessId))
      .limit(1);

    if (business) {
      await tx.insert(schema.notifications).values({
        userId: business.userId,
        type: "payment_received",
        title: `Payment received for ${inv.invoiceNumber}`,
        message: `${input.currency.toUpperCase()} ${appliedAmt.toFixed(2)} received automatically via ${input.provider} (Ref: ${input.referenceNumber}).`,
        linkUrl: `/app/invoices/${inv.id}`,
      });
    }

    const [clientUser] = await tx
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.clientId, inv.clientId))
      .limit(1);

    if (clientUser) {
      await tx.insert(schema.notifications).values({
        userId: clientUser.id,
        type: "payment_confirmed",
        title: `Payment confirmed for ${inv.invoiceNumber}`,
        message: `Your payment of ${input.currency.toUpperCase()} ${appliedAmt.toFixed(2)} via ${input.provider} was verified automatically.`,
        linkUrl: "/client/payments",
      });
    }

    return created!;
  });

  return { payment, idempotentReplay: false };
}
