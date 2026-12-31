import Decimal from "decimal.js";
import { ensureDbReady } from "@/db";
import { verifyRazorpayWebhookSignature } from "@/lib/integrations";
import { applyVerifiedGatewayPayment } from "@/lib/payment-settlement";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature");

    if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
      return jsonError("Invalid Razorpay webhook signature", 401);
    }

    const event = JSON.parse(rawBody) as {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            amount?: number;
            currency?: string;
            method?: string;
            order_id?: string;
            notes?: { invoiceId?: string; businessId?: string };
          };
        };
      };
    };

    if (event.event === "payment.captured" || event.event === "order.paid") {
      const entity = event.payload?.payment?.entity;
      const invoiceId = entity?.notes?.invoiceId;
      const businessId = entity?.notes?.businessId;
      if (entity?.id && entity.amount && invoiceId && businessId) {
        const db = await ensureDbReady();
        const result = await applyVerifiedGatewayPayment({
          db,
          businessId,
          invoiceId,
          amount: new Decimal(entity.amount).div(100).toFixed(4),
          currency: entity.currency || "INR",
          provider: "razorpay",
          paymentMethod: entity.method ? `Razorpay (${entity.method.toUpperCase()})` : "Razorpay",
          referenceNumber: entity.id,
          idempotencyKey: `rzp:${entity.id}`,
          notes: `Webhook ${event.event} (order ${entity.order_id || "n/a"})`,
        });
        return jsonOk({ received: true, settled: true, idempotentReplay: result.idempotentReplay });
      }
    }

    return jsonOk({ received: true, settled: false });
  } catch (err) {
    return handleApiError(err);
  }
}
