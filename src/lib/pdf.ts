import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { amountInWords, computeIndianGstBreakdown, formatMoney } from "./finance";

function pdfSafe(text: string): string {
  return text
    .replace(/₹/g, "Rs. ")
    .replace(/€/g, "EUR ")
    .replace(/£/g, "GBP ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
}

function hexToRgb(hex: string | null | undefined) {
  const clean = (hex || "#4338CA").replace("#", "");
  if (clean.length !== 6) return rgb(0.26, 0.22, 0.79);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(Number.isFinite(r) ? r : 0.26, Number.isFinite(g) ? g : 0.22, Number.isFinite(b) ? b : 0.79);
}

export interface DocumentPdfInput {
  docType: "INVOICE" | "ESTIMATE" | "RECEIPT" | "STATEMENT";
  docNumber: string;
  status: string;
  issueDate: string;
  dueDate?: string;
  currency: string;
  business: {
    name: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    taxId?: string | null;
  };
  client: {
    name: string;
    companyName?: string | null;
    email?: string | null;
    address?: string | null;
    taxId?: string | null;
  };
  items: Array<{
    description: string;
    hsnSac?: string | null;
    quantity: string;
    unitPrice: string;
    taxRate: string;
    lineTotal: string;
  }>;
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  shippingCharges?: string;
  grandTotal: string;
  amountPaid?: string;
  balanceDue?: string;
  notes?: string | null;
  terms?: string | null;
  paymentInstructions?: string | null;
  template?: {
    primaryColor?: string | null;
    pageSize?: string | null;
    orientation?: string | null;
    headerText?: string | null;
    footerText?: string | null;
  } | null;
}

export async function generateFinancialPdf(input: DocumentPdfInput): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const isLetter = input.template?.pageSize === "LETTER";
  const isLandscape = input.template?.orientation === "landscape";
  const baseWidth = isLetter ? 612 : 595.28;
  const baseHeight = isLetter ? 792 : 841.89;
  const width = isLandscape ? baseHeight : baseWidth;
  const height = isLandscape ? baseWidth : baseHeight;

  let page = pdfDoc.addPage([width, height]);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const primary = hexToRgb(input.template?.primaryColor);
  const slate900 = rgb(0.06, 0.09, 0.16);
  const slate500 = rgb(0.39, 0.45, 0.55);
  const borderCol = rgb(0.88, 0.91, 0.94);

  const margin = 48;
  let y = height - margin;

  // Accent header bar
  page.drawRectangle({
    x: 0,
    y: height - 8,
    width,
    height: 8,
    color: primary,
  });

  if (input.template?.headerText) {
    page.drawText(input.template.headerText.slice(0, 90), {
      x: margin,
      y,
      size: 9,
      font: fontRegular,
      color: slate500,
    });
    y -= 18;
  }

  // Business Name & Document Title
  page.drawText(input.business.name, {
    x: margin,
    y,
    size: 18,
    font: fontBold,
    color: slate900,
  });

  page.drawText(input.docType, {
    x: width - margin - fontBold.widthOfTextAtSize(input.docType, 20),
    y,
    size: 20,
    font: fontBold,
    color: primary,
  });

  y -= 18;
  const bizLines = [
    input.business.email,
    input.business.phone,
    input.business.address,
    input.business.taxId ? `Tax ID: ${input.business.taxId}` : null,
  ].filter(Boolean) as string[];

  let metaY = y;
  for (const line of bizLines) {
    page.drawText(line.slice(0, 65), { x: margin, y, size: 9.5, font: fontRegular, color: slate500 });
    y -= 13;
  }

  const metaLines = [
    `Number: ${input.docNumber}`,
    `Status: ${input.status.toUpperCase()}`,
    `Issue Date: ${input.issueDate}`,
    input.dueDate ? `Due Date: ${input.dueDate}` : null,
    `Currency: ${input.currency}`,
  ].filter(Boolean) as string[];

  for (const line of metaLines) {
    const w = fontRegular.widthOfTextAtSize(line, 9.5);
    page.drawText(line, { x: width - margin - w, y: metaY, size: 9.5, font: fontRegular, color: slate900 });
    metaY -= 13;
  }

  y = Math.min(y, metaY) - 18;
  page.drawLine({ start: { x: margin, y }, end: { x: width - margin, y }, thickness: 1, color: borderCol });
  y -= 20;

  // Bill To
  page.drawText("BILL TO", { x: margin, y, size: 8.5, font: fontBold, color: slate500 });
  y -= 14;
  page.drawText(input.client.companyName || input.client.name, {
    x: margin,
    y,
    size: 12,
    font: fontBold,
    color: slate900,
  });
  y -= 14;
  const clientLines = [
    input.client.companyName ? input.client.name : null,
    input.client.email,
    input.client.address,
    input.client.taxId ? `Tax ID: ${input.client.taxId}` : null,
  ].filter(Boolean) as string[];
  for (const line of clientLines) {
    page.drawText(line.slice(0, 70), { x: margin, y, size: 9.5, font: fontRegular, color: slate500 });
    y -= 13;
  }

  y -= 16;

  // Table header
  const drawTableHeader = () => {
    page.drawRectangle({
      x: margin,
      y: y - 4,
      width: width - margin * 2,
      height: 22,
      color: rgb(0.96, 0.97, 0.98),
    });
    page.drawText("S.NO", { x: margin + 8, y: y + 3, size: 8.5, font: fontBold, color: slate500 });
    page.drawText("DESCRIPTION", { x: margin + 38, y: y + 3, size: 8.5, font: fontBold, color: slate500 });
    page.drawText("QTY", { x: width - margin - 210, y: y + 3, size: 8.5, font: fontBold, color: slate500 });
    page.drawText("PRICE", { x: width - margin - 160, y: y + 3, size: 8.5, font: fontBold, color: slate500 });
    page.drawText("TAX %", { x: width - margin - 95, y: y + 3, size: 8.5, font: fontBold, color: slate500 });
    page.drawText("TOTAL", { x: width - margin - 45, y: y + 3, size: 8.5, font: fontBold, color: slate500 });
    y -= 24;
  };

  drawTableHeader();

  for (let idx = 0; idx < input.items.length; idx++) {
    const item = input.items[idx]!;
    if (y < 140) {
      page = pdfDoc.addPage([width, height]);
      y = height - margin;
      drawTableHeader();
    }
    const desc = item.hsnSac ? `${item.description} (${item.hsnSac})` : item.description;
    page.drawText(String(idx + 1), { x: margin + 8, y, size: 9.5, font: fontRegular, color: slate500 });
    page.drawText(pdfSafe(desc.slice(0, 46)), { x: margin + 38, y, size: 9.5, font: fontRegular, color: slate900 });
    page.drawText(pdfSafe(item.quantity), { x: width - margin - 210, y, size: 9.5, font: fontRegular, color: slate900 });
    page.drawText(pdfSafe(formatMoney(item.unitPrice, input.currency)), {
      x: width - margin - 160,
      y,
      size: 9.5,
      font: fontRegular,
      color: slate900,
    });
    page.drawText(`${item.taxRate}%`, { x: width - margin - 95, y, size: 9.5, font: fontRegular, color: slate900 });
    const totalStr = pdfSafe(formatMoney(item.lineTotal, input.currency));
    const totalW = fontBold.widthOfTextAtSize(totalStr, 9.5);
    page.drawText(totalStr, { x: width - margin - totalW - 4, y, size: 9.5, font: fontBold, color: slate900 });
    y -= 18;
    page.drawLine({ start: { x: margin, y: y + 6 }, end: { x: width - margin, y: y + 6 }, thickness: 0.5, color: borderCol });
  }

  y -= 12;
  const summaryX = width - margin - 200;
  const drawSummaryRow = (label: string, val: string, bold = false) => {
    const f = bold ? fontBold : fontRegular;
    const sz = bold ? 11 : 9.5;
    page.drawText(label, { x: summaryX, y, size: sz, font: f, color: bold ? slate900 : slate500 });
    const vw = f.widthOfTextAtSize(val, sz);
    page.drawText(val, { x: width - margin - vw - 4, y, size: sz, font: f, color: bold ? primary : slate900 });
    y -= 16;
  };

  drawSummaryRow("Subtotal", pdfSafe(formatMoney(input.subtotal, input.currency)));
  if (Number(input.discountTotal) > 0) {
    drawSummaryRow("Discount", pdfSafe(`-${formatMoney(input.discountTotal, input.currency)}`));
  }
  drawSummaryRow("Tax", pdfSafe(formatMoney(input.taxTotal, input.currency)));
  if (input.currency.toUpperCase() === "INR" && Number(input.taxTotal) > 0 && Number(input.subtotal) > 0) {
    const approxRate = (Number(input.taxTotal) / Number(input.subtotal)) * 100;
    const gst = computeIndianGstBreakdown({
      taxableAmount: input.subtotal,
      gstRate: approxRate.toFixed(2),
      isInterState: false,
    });
    drawSummaryRow("  CGST / SGST", pdfSafe(`${formatMoney(gst.cgstAmount, "INR")} + ${formatMoney(gst.sgstAmount, "INR")}`));
  }
  if (input.shippingCharges && Number(input.shippingCharges) > 0) {
    drawSummaryRow("Shipping", pdfSafe(formatMoney(input.shippingCharges, input.currency)));
  }
  drawSummaryRow("Grand Total", pdfSafe(formatMoney(input.grandTotal, input.currency)), true);

  if (input.amountPaid !== undefined && Number(input.amountPaid) > 0) {
    drawSummaryRow("Amount Paid", pdfSafe(formatMoney(input.amountPaid, input.currency)));
  }
  if (input.balanceDue !== undefined) {
    drawSummaryRow("Balance Due", pdfSafe(formatMoney(input.balanceDue, input.currency)), true);
  }

  y -= 8;
  page.drawText(`Amount in Words: ${amountInWords(input.grandTotal, input.currency)}`, {
    x: margin,
    y,
    size: 9,
    font: fontBold,
    color: slate900,
  });
  y -= 16;

  y -= 16;
  if (input.paymentInstructions) {
    page.drawText("Payment Instructions", { x: margin, y, size: 9, font: fontBold, color: slate900 });
    y -= 13;
    page.drawText(input.paymentInstructions.slice(0, 100), { x: margin, y, size: 9, font: fontRegular, color: slate500 });
    y -= 16;
  }
  if (input.notes) {
    page.drawText("Notes", { x: margin, y, size: 9, font: fontBold, color: slate900 });
    y -= 13;
    page.drawText(input.notes.slice(0, 100), { x: margin, y, size: 9, font: fontRegular, color: slate500 });
    y -= 16;
  }
  if (input.terms) {
    page.drawText("Terms & Conditions", { x: margin, y, size: 9, font: fontBold, color: slate900 });
    y -= 13;
    page.drawText(input.terms.slice(0, 100), { x: margin, y, size: 9, font: fontRegular, color: slate500 });
    y -= 18;
  }

  page.drawText(`Issued By: ${input.business.name}`, {
    x: margin,
    y: Math.max(46, y),
    size: 9,
    font: fontBold,
    color: slate900,
  });

  if (input.template?.footerText) {
    page.drawText(input.template.footerText.slice(0, 100), {
      x: margin,
      y: 28,
      size: 8.5,
      font: fontRegular,
      color: slate500,
    });
  }

  return pdfDoc.save();
}
