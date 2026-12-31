import { z } from "zod";
import { and, eq } from "drizzle-orm";
import Decimal from "decimal.js";
import { ensureDbReady, schema } from "@/db";
import { requireClientPortalAccess } from "@/lib/auth";
import { hashToken } from "@/lib/crypto";
import {
  applyVerifiedGatewayPayment,
  verifyRazorpayPaymentSignature,
} from "@/lib/payment-settlement";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const verifySchema = z.object({
  invoiceId: z.string().uuid().optional(),
  shareToken: z.string().min(10).optional(),
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
  amount: z.union([z.number(), z.string()]),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = verifySchema.parse(body);

    const valid = verifyRazorpayPaymentSignature({
      orderId: input.razorpay_order_id,
      paymentId: input.razorpay_payment_id,
      signature: input.razorpay_signature,
    });
    if (!valid) {
      return jsonError("Invalid Razorpay payment signature", 401);
    }

    const db = await ensureDbReady();
    let invoice: typeof schema.invoices.$inferSelect | undefined;

    if (input.shareToken) {
      const tokenHash = hashToken(input.shareToken);
      const [inv] = await db
        .select()
        .from(schema.invoices)
        .where(eq(schema.invoices.shareTokenHash, tokenHash))
        .limit(1);
      invoice = inv;
    } else if (input.invoiceId) {
      const portal = await requireClientPortalAccess();
      const [inv] = await db
        .select()
        .from(schema.invoices)
        .where(
          and(
            eq(schema.invoices.id, input.invoiceId),
            eq(schema.invoices.clientId, portal.client.id),
            eq(schema.invoices.businessId, portal.business.id)
          )
        )
        .limit(1);
      invoice = inv;
    } else {
      return jsonError("invoiceId or shareToken is required", 400);
    }

    if (!invoice) return jsonError("Invoice not found", 404);

    // Fetch authoritative paid amount from Razorpay Orders/Payments API when possible
    let paidAmount = new Decimal(input.amount).toFixed(4);
    let paidMethod = "Razorpay";
    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (keyId && keySecret) {
      const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
      const rzpRes = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(input.razorpay_payment_id)}`,
        { headers: { Authorization: `Basic ${authHeader}` } }
      );
      if (rzpRes.ok) {
        const pmt = (await rzpRes.json()) as {
          amount?: number;
          method?: string;
          order_id?: string;
          status?: string;
        };
        if (pmt.order_id && pmt.order_id !== input.razorpay_order_id) {
          return jsonError("Razorpay order ID mismatch", 400);
        }
        if (pmt.amount) paidAmount = new Decimal(pmt.amount).div(100).toFixed(4);
        if (pmt.method) paidMethod = `Razorpay (${pmt.method.toUpperCase()})`;
      }
    }

    const result = await applyVerifiedGatewayPayment({
      db,
      businessId: invoice.businessId,
      invoiceId: invoice.id,
      amount: paidAmount,
      currency: invoice.currency,
      provider: "razorpay",
      paymentMethod: paidMethod,
      referenceNumber: input.razorpay_payment_id,
      idempotencyKey: `rzp:${input.razorpay_payment_id}`,
      notes: `Verified Razorpay order ${input.razorpay_order_id}`,
    });

    return jsonOk(result, result.idempotentReplay ? 200 : 201);
  } catch (err) {
    return handleApiError(err);
  }
}
