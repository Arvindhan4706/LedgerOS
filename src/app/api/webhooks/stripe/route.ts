import { verifyStripeWebhookSignature } from "@/lib/integrations";
import { jsonError, jsonOk } from "@/lib/api";

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("stripe-signature");

  if (!verifyStripeWebhookSignature(rawBody, signature)) {
    return jsonError("Invalid Stripe webhook signature", 401);
  }

  return jsonOk({ received: true });
}
