import { describe, expect, it } from "vitest";
import { computeIndianGstBreakdown, computeInvoiceTotals } from "@/lib/finance";

describe("Backup Validation & GST Reconciliation", () => {
  it("verifies independent GST and invoice total calculations", () => {
    const qty = 2;
    const price = 5000;
    const discount = 1000;
    const taxable = qty * price - discount; // 9000
    const gst = computeIndianGstBreakdown({ taxableAmount: taxable, gstRate: 18, isInterState: false });
    expect(gst.cgstAmount).toBe("810.00");
    expect(gst.sgstAmount).toBe("810.00");
    expect(gst.totalTax).toBe("1620.00");

    const inv = computeInvoiceTotals({
      items: [{ description: "Dev", quantity: qty, unitPrice: price, taxRate: 18 }],
      invoiceDiscountType: "fixed",
      invoiceDiscountValue: discount,
      amountPaid: 3000,
    });
    expect(inv.subtotal).toBe("10000.00");
    expect(inv.discountTotal).toBe("1000.00");
    expect(inv.taxTotal).toBe("1800.00");
    expect(inv.grandTotal).toBe("10800.00");
    expect(inv.balanceDue).toBe("7800.00");
  });
});
