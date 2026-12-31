import { jsonOk } from "@/lib/api";

export async function GET() {
  const razorpay = Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()
  );
  const stripe = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
  return jsonOk({ razorpay, stripe });
}
