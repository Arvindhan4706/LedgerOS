import crypto from "node:crypto";

export type PaymentProviderName = "stripe" | "razorpay" | "paypal";

export interface ProviderStatus {
  provider: string;
  configured: boolean;
  mode: "live_ready" | "awaiting_configuration";
  requiredEnvVars: string[];
}

export function getIntegrationStatuses(): ProviderStatus[] {
  return [
    {
      provider: "stripe",
      configured: Boolean(process.env.STRIPE_SECRET_KEY?.trim() && process.env.STRIPE_WEBHOOK_SECRET?.trim()),
      mode:
        process.env.STRIPE_SECRET_KEY?.trim() && process.env.STRIPE_WEBHOOK_SECRET?.trim()
          ? "live_ready"
          : "awaiting_configuration",
      requiredEnvVars: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"],
    },
    {
      provider: "razorpay",
      configured: Boolean(
        process.env.RAZORPAY_KEY_ID?.trim() &&
          process.env.RAZORPAY_KEY_SECRET?.trim() &&
          process.env.RAZORPAY_WEBHOOK_SECRET?.trim()
      ),
      mode:
        process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_WEBHOOK_SECRET?.trim()
          ? "live_ready"
          : "awaiting_configuration",
      requiredEnvVars: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"],
    },
    {
      provider: "paypal",
      configured: Boolean(process.env.PAYPAL_CLIENT_ID?.trim() && process.env.PAYPAL_CLIENT_SECRET?.trim()),
      mode:
        process.env.PAYPAL_CLIENT_ID?.trim() && process.env.PAYPAL_CLIENT_SECRET?.trim()
          ? "live_ready"
          : "awaiting_configuration",
      requiredEnvVars: ["PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET", "PAYPAL_WEBHOOK_ID"],
    },
    {
      provider: "smtp",
      configured: Boolean(
        process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()
      ),
      mode:
        process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim()
          ? "live_ready"
          : "awaiting_configuration",
      requiredEnvVars: ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM"],
    },
    {
      provider: "google_oauth",
      configured: Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()),
      mode:
        process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
          ? "live_ready"
          : "awaiting_configuration",
      requiredEnvVars: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
    },
    {
      provider: "gemini_ai",
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      mode: process.env.GEMINI_API_KEY?.trim() ? "live_ready" : "awaiting_configuration",
      requiredEnvVars: ["GEMINI_API_KEY"],
    },
  ];
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secretOverride?: string
): boolean {
  const secret = secretOverride ?? process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!secret || !signatureHeader) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  if (signatureHeader.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(signatureHeader), Buffer.from(expected));
}

export function verifyStripeWebhookSignature(
  rawBody: string,
  sigHeader: string | null,
  secretOverride?: string
): boolean {
  const secret = secretOverride ?? process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret || !sigHeader) return false;
  const parts = Object.fromEntries(
    sigHeader.split(",").map((kv) => {
      const [k, v] = kv.split("=");
      return [k?.trim() ?? "", v?.trim() ?? ""];
    })
  );
  const timestamp = parts["t"];
  const v1 = parts["v1"];
  if (!timestamp || !v1) return false;
  const signedPayload = `${timestamp}.${rawBody}`;
  const expected = crypto.createHmac("sha256", secret).update(signedPayload).digest("hex");
  if (v1.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(expected));
}
