import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyRazorpayPaymentSignature } from "@/lib/payment-settlement";
import {
  verifyRazorpayWebhookSignature,
  verifyStripeWebhookSignature,
} from "@/lib/integrations";

describe("Automated Payment Gateway Verification", () => {
  it("verifies valid Razorpay Checkout HMAC signature and rejects tampered ones", () => {
    const secret = "rzp_test_secret_123";
    const orderId = "order_ABC123";
    const paymentId = "pay_XYZ789";
    const sig = crypto
      .createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    expect(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature: sig,
        secretOverride: secret,
      })
    ).toBe(true);

    expect(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId: "pay_TAMPERED",
        signature: sig,
        secretOverride: secret,
      })
    ).toBe(false);
  });

  it("verifies Razorpay & Stripe webhook signatures", () => {
    const secret = "whsec_test_456";
    const body = JSON.stringify({ event: "payment.captured" });
    const rzpSig = crypto.createHmac("sha256", secret).update(body).digest("hex");
    expect(verifyRazorpayWebhookSignature(body, rzpSig, secret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(body, "bad_sig", secret)).toBe(false);

    const ts = "1700000000";
    const stripeSig = crypto.createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
    expect(verifyStripeWebhookSignature(body, `t=${ts},v1=${stripeSig}`, secret)).toBe(true);
    expect(verifyStripeWebhookSignature(body, `t=${ts},v1=bad`, secret)).toBe(false);
  });
});
