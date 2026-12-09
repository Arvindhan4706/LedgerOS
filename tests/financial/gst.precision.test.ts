import { describe, expect, it } from "vitest";
import { computeIndianGstBreakdown, computeInvoiceTotals } from "@/lib/finance";

describe("Phase 2: Financial Precision & GST Edge Cases", () => {
  it("handles micro-amounts (0.01, 0.10, 0.50, 999.99) without floating-point drift", () => {
    const res = computeInvoiceTotals({
      items: [
        { description: "A", quantity: "1", unitPrice: "0.01", taxRate: "18" },
        { description: "B", quantity: "1", unitPrice: "0.10", taxRate: "18" },
        { description: "C", quantity: "1", unitPrice: "0.50", taxRate: "18" },
        { description: "D", quantity: "1", unitPrice: "999.99", taxRate: "18" },
      ],
    });
    expect(res.subtotal).toBe("1000.60");
    expect(res.taxTotal).toBe("180.11");
    expect(res.grandTotal).toBe("1180.71");
  });

  it("handles fractional quantities and CGST/SGST vs IGST split", () => {
    const res = computeInvoiceTotals({
      items: [{ description: "Consulting", quantity: "2.5", unitPrice: "1200", taxRate: "0" }],
      invoiceDiscountType: "percentage",
      invoiceDiscountValue: "10",
    });
    expect(res.subtotal).toBe("3000.00");
    expect(res.discountTotal).toBe("300.00");

    const intra = computeIndianGstBreakdown({ taxableAmount: "2700.00", gstRate: "18", isInterState: false });
    expect(intra.cgstAmount).toBe("243.00");
    expect(intra.sgstAmount).toBe("243.00");
    expect(intra.totalTax).toBe("486.00");

    const inter = computeIndianGstBreakdown({ taxableAmount: "2700.00", gstRate: "18", isInterState: true });
    expect(inter.igstAmount).toBe("486.00");
    expect(inter.cgstAmount).toBe("0.00");
  });
});
