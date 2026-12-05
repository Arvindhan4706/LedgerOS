import { verifyRazorpayWebhookSignature } from "@/lib/integrations";
import { jsonError, jsonOk } from "@/lib/api";

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature");

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return jsonError("Invalid Razorpay webhook signature", 401);
  }

  return jsonOk({ received: true });
}
