import Decimal from "decimal.js";

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

export type DiscountType = "percentage" | "fixed";

export interface LineItemInput {
  description: string;
  unit?: string;
  hsnSac?: string;
  quantity: string | number;
  unitPrice: string | number;
  discountType?: DiscountType | null;
  discountValue?: string | number | null;
  taxRate?: string | number | null;
  isTaxInclusive?: boolean;
  isCompoundTax?: boolean;
}

export interface ComputedLineItem {
  lineSubtotal: string;
  lineDiscount: string;
  taxableAmount: string;
  lineTax: string;
  lineTotal: string;
}

export interface InvoiceDiscountInput {
  label: string;
  discountType: DiscountType;
  discountValue: string | number;
}

export interface AdditionalTaxInput {
  name: string;
  taxType: string;
  rate: string | number;
  isCompound?: boolean;
}

export interface InvoiceCalculationInput {
  items: LineItemInput[];
  invoiceDiscountType?: DiscountType | null;
  invoiceDiscountValue?: string | number | null;
  additionalDiscounts?: InvoiceDiscountInput[];
  additionalTaxes?: AdditionalTaxInput[];
  shippingCharges?: string | number | null;
  amountPaid?: string | number | null;
  decimals?: number;
}

export interface ComputedInvoiceTotals {
  items: ComputedLineItem[];
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  shippingCharges: string;
  grandTotal: string;
  amountPaid: string;
  balanceDue: string;
  taxBreakdown: Array<{
    name: string;
    taxType: string;
    rate: string;
    taxableAmount: string;
    taxAmount: string;
  }>;
}

export function toDecimal(val: string | number | null | undefined): Decimal {
  if (val === null || val === undefined || val === "") return new Decimal(0);
  return new Decimal(val);
}

export function formatFixed(val: Decimal, decimals = 2): string {
  return val.toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toFixed(decimals);
}

export function computeLineItem(input: LineItemInput, decimals = 2): ComputedLineItem {
  const qty = toDecimal(input.quantity);
  const price = toDecimal(input.unitPrice);
  if (qty.isNegative() || price.isNegative()) {
    throw new Error("Quantity and unit price must be non-negative");
  }

  const gross = qty.mul(price);
  let discount = new Decimal(0);

  if (input.discountType === "percentage" && input.discountValue) {
    const pct = toDecimal(input.discountValue);
    if (pct.isNegative() || pct.gt(100)) {
      throw new Error("Percentage discount must be between 0 and 100");
    }
    discount = gross.mul(pct).div(100);
  } else if (input.discountType === "fixed" && input.discountValue) {
    discount = Decimal.min(gross, Decimal.max(0, toDecimal(input.discountValue)));
  }

  const netAfterDiscount = gross.minus(discount);
  const taxRate = toDecimal(input.taxRate);
  if (taxRate.isNegative()) {
    throw new Error("Tax rate must be non-negative");
  }

  let taxableAmount = netAfterDiscount;
  let lineTax = new Decimal(0);
  let lineTotal = netAfterDiscount;

  if (taxRate.gt(0)) {
    if (input.isTaxInclusive) {
      // Price already includes tax: taxable = net / (1 + r/100)
      const divisor = new Decimal(1).plus(taxRate.div(100));
      taxableAmount = netAfterDiscount.div(divisor);
      lineTax = netAfterDiscount.minus(taxableAmount);
      lineTotal = netAfterDiscount;
    } else {
      lineTax = netAfterDiscount.mul(taxRate).div(100);
      lineTotal = netAfterDiscount.plus(lineTax);
    }
  }

  return {
    lineSubtotal: formatFixed(gross, decimals),
    lineDiscount: formatFixed(discount, decimals),
    taxableAmount: formatFixed(taxableAmount, decimals),
    lineTax: formatFixed(lineTax, decimals),
    lineTotal: formatFixed(lineTotal, decimals),
  };
}

export function computeInvoiceTotals(input: InvoiceCalculationInput): ComputedInvoiceTotals {
  const decimals = input.decimals ?? 2;
  const computedItems = input.items.map((item) => computeLineItem(item, decimals));

  let subtotal = new Decimal(0);
  let lineDiscountSum = new Decimal(0);
  let lineTaxSum = new Decimal(0);
  let taxableBaseAfterLines = new Decimal(0);

  for (const item of computedItems) {
    subtotal = subtotal.plus(item.lineSubtotal);
    lineDiscountSum = lineDiscountSum.plus(item.lineDiscount);
    lineTaxSum = lineTaxSum.plus(item.lineTax);
    taxableBaseAfterLines = taxableBaseAfterLines.plus(item.taxableAmount);
  }

  // Invoice-level discount applies to post-line-discount subtotal
  let invoiceLevelDiscount = new Decimal(0);
  const netBeforeInvDiscount = subtotal.minus(lineDiscountSum);

  if (input.invoiceDiscountType === "percentage" && input.invoiceDiscountValue) {
    const pct = toDecimal(input.invoiceDiscountValue);
    if (pct.isNegative() || pct.gt(100)) {
      throw new Error("Invoice percentage discount must be between 0 and 100");
    }
    invoiceLevelDiscount = netBeforeInvDiscount.mul(pct).div(100);
  } else if (input.invoiceDiscountType === "fixed" && input.invoiceDiscountValue) {
    invoiceLevelDiscount = Decimal.min(
      netBeforeInvDiscount,
      Decimal.max(0, toDecimal(input.invoiceDiscountValue))
    );
  }

  if (input.additionalDiscounts?.length) {
    for (const d of input.additionalDiscounts) {
      const remaining = Decimal.max(0, netBeforeInvDiscount.minus(invoiceLevelDiscount));
      if (d.discountType === "percentage") {
        invoiceLevelDiscount = invoiceLevelDiscount.plus(
          remaining.mul(toDecimal(d.discountValue)).div(100)
        );
      } else {
        invoiceLevelDiscount = invoiceLevelDiscount.plus(
          Decimal.min(remaining, Decimal.max(0, toDecimal(d.discountValue)))
        );
      }
    }
  }

  const totalDiscount = lineDiscountSum.plus(invoiceLevelDiscount);
  const discountedTaxableBase = Decimal.max(0, taxableBaseAfterLines.minus(invoiceLevelDiscount));

  const taxBreakdown: ComputedInvoiceTotals["taxBreakdown"] = [];
  let additionalTaxSum = new Decimal(0);

  if (input.additionalTaxes?.length) {
    // Non-compound taxes first, then compound taxes on (base + prior taxes)
    const nonCompound = input.additionalTaxes.filter((t) => !t.isCompound);
    const compound = input.additionalTaxes.filter((t) => t.isCompound);

    for (const t of nonCompound) {
      const rate = toDecimal(t.rate);
      const amt = discountedTaxableBase.mul(rate).div(100);
      additionalTaxSum = additionalTaxSum.plus(amt);
      taxBreakdown.push({
        name: t.name,
        taxType: t.taxType,
        rate: formatFixed(rate, 4),
        taxableAmount: formatFixed(discountedTaxableBase, decimals),
        taxAmount: formatFixed(amt, decimals),
      });
    }

    for (const t of compound) {
      const rate = toDecimal(t.rate);
      const compoundBase = discountedTaxableBase.plus(lineTaxSum).plus(additionalTaxSum);
      const amt = compoundBase.mul(rate).div(100);
      additionalTaxSum = additionalTaxSum.plus(amt);
      taxBreakdown.push({
        name: t.name,
        taxType: t.taxType,
        rate: formatFixed(rate, 4),
        taxableAmount: formatFixed(compoundBase, decimals),
        taxAmount: formatFixed(amt, decimals),
      });
    }
  }

  const totalTax = lineTaxSum.plus(additionalTaxSum);
  const shipping = Decimal.max(0, toDecimal(input.shippingCharges));
  const grandTotal = Decimal.max(
    0,
    subtotal.minus(totalDiscount).plus(totalTax).plus(shipping)
  );
  const amountPaid = Decimal.max(0, toDecimal(input.amountPaid));
  const balanceDue = Decimal.max(0, grandTotal.minus(amountPaid));

  return {
    items: computedItems,
    subtotal: formatFixed(subtotal, decimals),
    discountTotal: formatFixed(totalDiscount, decimals),
    taxTotal: formatFixed(totalTax, decimals),
    shippingCharges: formatFixed(shipping, decimals),
    grandTotal: formatFixed(grandTotal, decimals),
    amountPaid: formatFixed(amountPaid, decimals),
    balanceDue: formatFixed(balanceDue, decimals),
    taxBreakdown,
  };
}

export function convertCurrencyAmount(
  amount: string | number,
  exchangeRate: string | number,
  decimals = 2
): string {
  const rate = toDecimal(exchangeRate);
  if (rate.lte(0)) {
    throw new Error("Exchange rate must be greater than zero");
  }
  return formatFixed(toDecimal(amount).mul(rate), decimals);
}

export function formatMoney(
  amount: string | number,
  currencyCode?: string | null,
  locale = "en-US"
): string {
  const num = Number(amount);
  const safeNum = Number.isFinite(num) ? num : 0;
  if (!currencyCode) {
    return new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeNum);
  }
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeNum);
  } catch {
    return `${currencyCode} ${safeNum.toFixed(2)}`;
  }
}

export type InvoiceStatus =
  | "draft"
  | "sent"
  | "viewed"
  | "partially_paid"
  | "paid"
  | "overdue"
  | "cancelled"
  | "void"
  | "archived"
  | "disputed";

const INVOICE_TRANSITIONS: Record<InvoiceStatus, InvoiceStatus[]> = {
  draft: ["sent", "cancelled", "void", "archived"],
  sent: ["viewed", "partially_paid", "paid", "overdue", "cancelled", "void", "disputed"],
  viewed: ["partially_paid", "paid", "overdue", "cancelled", "void", "disputed"],
  partially_paid: ["paid", "overdue", "disputed", "void", "archived"],
  paid: ["archived", "disputed"],
  overdue: ["partially_paid", "paid", "cancelled", "void", "disputed"],
  disputed: ["partially_paid", "paid", "void", "cancelled"],
  cancelled: ["archived"],
  void: ["archived"],
  archived: [],
};

export function canTransitionInvoiceStatus(from: InvoiceStatus, to: InvoiceStatus): boolean {
  if (from === to) return true;
  return INVOICE_TRANSITIONS[from]?.includes(to) ?? false;
}

export type EstimateStatus =
  | "draft"
  | "sent"
  | "viewed"
  | "accepted"
  | "rejected"
  | "expired"
  | "converted";

const ESTIMATE_TRANSITIONS: Record<EstimateStatus, EstimateStatus[]> = {
  draft: ["sent", "expired"],
  sent: ["viewed", "accepted", "rejected", "expired"],
  viewed: ["accepted", "rejected", "expired"],
  accepted: ["converted"],
  rejected: ["draft"],
  expired: ["draft"],
  converted: [],
};

export function canTransitionEstimateStatus(from: EstimateStatus, to: EstimateStatus): boolean {
  if (from === to) return true;
  return ESTIMATE_TRANSITIONS[from]?.includes(to) ?? false;
}

export function formatInvoiceNumber(
  format: string | null | undefined,
  prefix: string | null | undefined,
  sequence: number,
  date = new Date()
): string {
  const padSeq = String(sequence).padStart(4, "0");
  const pfx = (prefix ?? "").trim();
  const yyyy = String(date.getUTCFullYear());
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");

  if (!format || !format.trim()) {
    return pfx ? `${pfx}-${padSeq}` : padSeq;
  }

  return format
    .replaceAll("{PREFIX}", pfx)
    .replaceAll("{YYYY}", yyyy)
    .replaceAll("{MM}", mm)
    .replaceAll("{SEQ}", padSeq)
    .replace(/^-+|-+$/g, "")
    .replace(/--+/g, "-");
}

export function amountInWords(amount: string | number, currency = "USD"): string {
  const num = Math.floor(Math.max(0, Number(amount) || 0));
  if (num === 0) return `${currency.toUpperCase()} Zero Only.`;

  const ones = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen",
  ];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  const twoDigits = (n: number): string => {
    if (n < 20) return ones[n] || "";
    const t = tens[Math.floor(n / 10)] || "";
    const o = ones[n % 10] || "";
    return o ? `${t} ${o}` : t;
  };

  const threeDigits = (n: number): string => {
    const h = Math.floor(n / 100);
    const rem = n % 100;
    const hPart = h > 0 ? `${ones[h]} Hundred` : "";
    const rPart = rem > 0 ? twoDigits(rem) : "";
    return [hPart, rPart].filter(Boolean).join(" ");
  };

  const upperCur = currency.toUpperCase();
  const currencyLabel =
    upperCur === "INR"
      ? "Indian Rupees"
      : upperCur === "USD"
        ? "US Dollars"
        : upperCur === "EUR"
          ? "Euros"
          : upperCur === "GBP"
            ? "British Pounds"
            : upperCur;

  let words = "";
  if (upperCur === "INR") {
    const crore = Math.floor(num / 10000000);
    const lakh = Math.floor((num % 10000000) / 100000);
    const thousand = Math.floor((num % 100000) / 1000);
    const rest = num % 1000;
    words = [
      crore > 0 ? `${twoDigits(crore)} Crore` : "",
      lakh > 0 ? `${twoDigits(lakh)} Lakh` : "",
      thousand > 0 ? `${twoDigits(thousand)} Thousand` : "",
      rest > 0 ? threeDigits(rest) : "",
    ]
      .filter(Boolean)
      .join(" ");
  } else {
    const million = Math.floor(num / 1000000);
    const thousand = Math.floor((num % 1000000) / 1000);
    const rest = num % 1000;
    words = [
      million > 0 ? `${threeDigits(million)} Million` : "",
      thousand > 0 ? `${threeDigits(thousand)} Thousand` : "",
      rest > 0 ? threeDigits(rest) : "",
    ]
      .filter(Boolean)
      .join(" ");
  }

  return `${currencyLabel} ${words.trim()} Only.`;
}

export function buildUpiUri(params: {
  upiId: string;
  payeeName: string;
  amount: string | number;
  note?: string;
}): string {
  const pa = encodeURIComponent(params.upiId.trim());
  const pn = encodeURIComponent(params.payeeName.trim());
  const am = Number(params.amount || 0).toFixed(2);
  const tn = encodeURIComponent((params.note || "Invoice Payment").slice(0, 50));
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
}

export function extractUpiId(text: string | null | undefined): string | null {
  if (!text) return null;
  const match = text.match(/[a-zA-Z0-9._-]+@[a-zA-Z0-9]+/);
  return match ? match[0] : null;
}

export function computeIndianGstBreakdown(params: {
  taxableAmount: string | number;
  gstRate: string | number;
  isInterState: boolean;
  decimals?: number;
}) {
  const decimals = params.decimals ?? 2;
  const base = Decimal.max(0, toDecimal(params.taxableAmount));
  const rate = Decimal.max(0, toDecimal(params.gstRate));
  const totalGst = base.mul(rate).div(100);

  if (params.isInterState) {
    return {
      cgstRate: "0.00",
      cgstAmount: formatFixed(new Decimal(0), decimals),
      sgstRate: "0.00",
      sgstAmount: formatFixed(new Decimal(0), decimals),
      igstRate: formatFixed(rate, 2),
      igstAmount: formatFixed(totalGst, decimals),
      totalTax: formatFixed(totalGst, decimals),
    };
  }

  const halfRate = rate.div(2);
  const cgst = base.mul(halfRate).div(100);
  const sgst = totalGst.minus(cgst);
  return {
    cgstRate: formatFixed(halfRate, 2),
    cgstAmount: formatFixed(cgst, decimals),
    sgstRate: formatFixed(halfRate, 2),
    sgstAmount: formatFixed(sgst, decimals),
    igstRate: "0.00",
    igstAmount: formatFixed(new Decimal(0), decimals),
    totalTax: formatFixed(totalGst, decimals),
  };
}
