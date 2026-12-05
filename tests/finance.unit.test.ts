import { describe, it, expect } from "vitest";
import {
  computeLineItem,
  computeInvoiceTotals,
  convertCurrencyAmount,
  canTransitionInvoiceStatus,
  canTransitionEstimateStatus,
  formatInvoiceNumber,
} from "@/lib/finance";

describe("Financial Calculation Engine (Decimal.js)", () => {
  it("avoids floating-point precision errors (0.1 + 0.2)", () => {
    const line = computeLineItem({
      description: "Precision Check",
      quantity: "0.1",
      unitPrice: "0.2",
      taxRate: "0",
    });
    expect(line.lineSubtotal).toBe("0.02");
    expect(line.lineTotal).toBe("0.02");
  });

  it("computes exclusive tax and percentage line discount accurately", () => {
    const line = computeLineItem({
      description: "Design Retainer",
      quantity: 2,
      unitPrice: 500,
      discountType: "percentage",
      discountValue: 10,
      taxRate: 18,
      isTaxInclusive: false,
    });
    // 2 * 500 = 1000, 10% discount = 100, taxable = 900, 18% tax = 162, total = 1062
    expect(line.lineSubtotal).toBe("1000.00");
    expect(line.lineDiscount).toBe("100.00");
    expect(line.taxableAmount).toBe("900.00");
    expect(line.lineTax).toBe("162.00");
    expect(line.lineTotal).toBe("1062.00");
  });

  it("computes tax-inclusive line items accurately", () => {
    const line = computeLineItem({
      description: "Inclusive Service",
      quantity: 1,
      unitPrice: 118,
      taxRate: 18,
      isTaxInclusive: true,
    });
    expect(line.taxableAmount).toBe("100.00");
    expect(line.lineTax).toBe("18.00");
    expect(line.lineTotal).toBe("118.00");
  });

  it("computes invoice-level discounts, compound taxes, shipping, and balance due", () => {
    const totals = computeInvoiceTotals({
      items: [
        { description: "Dev", quantity: 10, unitPrice: 100, taxRate: 0 },
      ],
      invoiceDiscountType: "fixed",
      invoiceDiscountValue: 100,
      additionalTaxes: [
        { name: "CGST", taxType: "cgst", rate: 9, isCompound: false },
        { name: "SGST", taxType: "sgst", rate: 9, isCompound: false },
        { name: "Cess", taxType: "custom", rate: 1, isCompound: true },
      ],
      shippingCharges: 50,
      amountPaid: 400,
    });

    // Subtotal 1000 - 100 discount = 900 taxable
    // CGST 9% of 900 = 81; SGST 9% of 900 = 81; Compound Cess 1% of (900 + 162 = 1062) = 10.62
    // Total tax = 172.62; Grand total = 900 + 172.62 + 50 = 1122.62; Balance = 722.62
    expect(totals.subtotal).toBe("1000.00");
    expect(totals.discountTotal).toBe("100.00");
    expect(totals.taxTotal).toBe("172.62");
    expect(totals.grandTotal).toBe("1122.62");
    expect(totals.balanceDue).toBe("722.62");
  });

  it("converts multi-currency amounts with explicit exchange rate", () => {
    expect(convertCurrencyAmount("100.00", "83.50", 2)).toBe("8350.00");
    expect(() => convertCurrencyAmount("100", "0")).toThrow();
  });

  it("enforces invoice and estimate lifecycle state machines", () => {
    expect(canTransitionInvoiceStatus("draft", "sent")).toBe(true);
    expect(canTransitionInvoiceStatus("paid", "draft")).toBe(false);
    expect(canTransitionInvoiceStatus("void", "paid")).toBe(false);
    expect(canTransitionEstimateStatus("accepted", "converted")).toBe(true);
    expect(canTransitionEstimateStatus("converted", "draft")).toBe(false);
  });

  it("formats dynamic invoice numbers cleanly", () => {
    const d = new Date("2026-04-15T00:00:00Z");
    expect(formatInvoiceNumber("{PREFIX}-{YYYY}-{MM}-{SEQ}", "INV", 7, d)).toBe("INV-2026-04-0007");
    expect(formatInvoiceNumber(null, "ACME", 42, d)).toBe("ACME-0042");
  });
});
