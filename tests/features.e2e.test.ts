import { describe, expect, it } from "vitest";
import { amountInWords, buildUpiUri, extractUpiId } from "@/lib/finance";

describe("New Features E2E & Unit Verification", () => {
  it("builds valid UPI payment URI and extracts UPI ID from payment instructions", () => {
    const upi = extractUpiId("Pay via UPI: arvindhan@okaxis or NEFT");
    expect(upi).toBe("arvindhan@okaxis");

    const uri = buildUpiUri({
      upiId: upi!,
      payeeName: "NEXORA DIGITAL",
      amount: "5000",
      note: "Invoice ND-2026-0001",
    });
    expect(uri).toContain("upi://pay?");
    expect(uri).toContain("pa=arvindhan%40okaxis");
    expect(uri).toContain("am=5000.00");
    expect(uri).toContain("cu=INR");
  });

  it("formats Amount in Words for INR and USD", () => {
    expect(amountInWords("10000", "INR")).toBe("Indian Rupees Ten Thousand Only.");
    expect(amountInWords("2500", "USD")).toBe("US Dollars Two Thousand Five Hundred Only.");
  });
});
