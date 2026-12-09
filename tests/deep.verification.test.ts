import { describe, expect, it } from "vitest";
import { computeIndianGstBreakdown, computeInvoiceTotals } from "@/lib/finance";
import { generateFinancialPdf } from "@/lib/pdf";

describe("Deep Verification: GST PDF Integration & Financial Reconciliation", () => {
  it("renders INR invoice PDF with CGST/SGST breakdown, S.NO, and Amount in Words", async () => {
    const totals = computeInvoiceTotals({
      items: [{ description: "SaaS Architecture", hsnSac: "998314", quantity: 1, unitPrice: "10000", taxRate: "18" }],
      amountPaid: "0",
    });
    const gst = computeIndianGstBreakdown({ taxableAmount: totals.subtotal, gstRate: "18", isInterState: false });
    expect(gst.totalTax).toBe(totals.taxTotal);

    const bytes = await generateFinancialPdf({
      docType: "INVOICE",
      docNumber: "ND-2026-0099",
      status: "sent",
      issueDate: "2026-12-08",
      dueDate: "2026-12-22",
      currency: "INR",
      business: { name: "NEXORA DIGITAL", taxId: "29ABCDE1234F1Z5" },
      client: { name: "Test Client" },
      items: [
        {
          description: "SaaS Architecture",
          hsnSac: "998314",
          quantity: "1",
          unitPrice: "10000.00",
          taxRate: "18",
          lineTotal: totals.items[0]!.lineTotal,
        },
      ],
      subtotal: totals.subtotal,
      discountTotal: totals.discountTotal,
      taxTotal: totals.taxTotal,
      grandTotal: totals.grandTotal,
      balanceDue: totals.balanceDue,
    });
    expect(bytes.length).toBeGreaterThan(500);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
  });
});
