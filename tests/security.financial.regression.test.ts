import { describe, expect, it } from "vitest";
import { computeIndianGstBreakdown, computeInvoiceTotals } from "@/lib/finance";

describe("Financial Accuracy & GST Regression Suite", () => {
  it("handles zero-value invoices and clamps negative inputs safely", () => {
    const res = computeInvoiceTotals({
      items: [{ description: "Free Consult", quantity: 1, unitPrice: 0, taxRate: 18 }],
      amountPaid: -50,
    });
    expect(res.subtotal).toBe("0.00");
    expect(res.taxTotal).toBe("0.00");
    expect(res.grandTotal).toBe("0.00");
    expect(res.balanceDue).toBe("0.00");
  });

  it("maintains Decimal.js precision on large amounts, discounts, shipping, and overpayments", () => {
    const res = computeInvoiceTotals({
      items: [
        { description: "Enterprise Retainer", quantity: "3", unitPrice: "33333.33", taxRate: "18" },
      ],
      invoiceDiscountType: "fixed",
      invoiceDiscountValue: "9999.99",
      shippingCharges: "250.00",
      amountPaid: "120000.00",
    });
    expect(res.subtotal).toBe("99999.99");
    expect(res.discountTotal).toBe("9999.99");
    expect(Number(res.grandTotal)).toBeGreaterThan(100000);
    expect(res.balanceDue).toBe("0.00");
  });

  it("computes intra-state CGST+SGST and inter-state IGST accurately", () => {
    const intra = computeIndianGstBreakdown({
      taxableAmount: "10000",
      gstRate: "18",
      isInterState: false,
    });
    expect(intra.cgstRate).toBe("9.00");
    expect(intra.cgstAmount).toBe("900.00");
    expect(intra.sgstRate).toBe("9.00");
    expect(intra.sgstAmount).toBe("900.00");
    expect(intra.igstAmount).toBe("0.00");
    expect(intra.totalTax).toBe("1800.00");

    const inter = computeIndianGstBreakdown({
      taxableAmount: "10000",
      gstRate: "18",
      isInterState: true,
    });
    expect(inter.cgstAmount).toBe("0.00");
    expect(inter.sgstAmount).toBe("0.00");
    expect(inter.igstRate).toBe("18.00");
    expect(inter.igstAmount).toBe("1800.00");
    expect(inter.totalTax).toBe("1800.00");
  });
});
