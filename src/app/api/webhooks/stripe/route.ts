import Decimal from "decimal.js";
import { ensureDbReady } from "@/db";
import { verifyStripeWebhookSignature } from "@/lib/integrations";
import { applyVerifiedGatewayPayment } from "@/lib/payment-settlement";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("stripe-signature");

    if (!verifyStripeWebhookSignature(rawBody, signature)) {
      return jsonError("Invalid Stripe webhook signature", 401);
    }

    const event = JSON.parse(rawBody) as {
      type?: string;
      data?: {
        object?: {
          id?: string;
          payment_intent?: string;
          amount_total?: number;
          currency?: string;
          metadata?: { invoiceId?: string; businessId?: string };
        };
      };
    };

    if (event.type === "checkout.session.completed") {
      const obj = event.data?.object;
      const invoiceId = obj?.metadata?.invoiceId;
      const businessId = obj?.metadata?.businessId;
      const refId = obj?.payment_intent || obj?.id;
      if (refId && obj?.amount_total && invoiceId && businessId) {
        const db = await ensureDbReady();
        const result = await applyVerifiedGatewayPayment({
          db,
          businessId,
          invoiceId,
          amount: new Decimal(obj.amount_total).div(100).toFixed(4),
          currency: (obj.currency || "USD").toUpperCase(),
          provider: "stripe",
          paymentMethod: "Stripe (Card)",
          referenceNumber: refId,
          idempotencyKey: `stripe:${refId}`,
          notes: `Webhook checkout.session.completed (${obj.id})`,
        });
        return jsonOk({ received: true, settled: true, idempotentReplay: result.idempotentReplay });
      }
    }

    return jsonOk({ received: true, settled: false });
  } catch (err) {
    return handleApiError(err);
  }
}
