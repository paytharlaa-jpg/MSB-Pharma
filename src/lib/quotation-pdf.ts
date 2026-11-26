import jsPDF from "jspdf";
import { COMPANY } from "./company";
import { amountInWords } from "./invoice-input";
import { drawFooter, loadLogo, fmtDate } from "./grn-pdf";

type RGB = [number, number, number];
const BLUE: RGB = [27, 77, 179];
const GREEN: RGB = [58, 154, 30];
const NAVY: RGB = [15, 45, 107];
const TINT: RGB = [234, 241, 251];
const GREY: RGB = [128, 128, 128];
const L = 34;
const R = 561.3;
const MID_L = 292;
const BOTTOM = 790;

export interface QuotationPdfData {
  quotationNumber: string;
  quotationDate: Date;
  validUntilDate: Date | null;
  customerName: string;
  customerContactPerson: string | null;
  customerAddress: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  customerGstin: string | null;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  grandTotal: number;
  terms: string | null;
  items: Array<{
    productName: string;
    description?: string | null;
    grade?: string | null;
    quantity: number;
    unit: string;
    unitPrice: number;
    lineTotal: number;
  }>;
}

const money = (n: number) =>
  Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qtyFmt = (n: number) =>
  Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 });

function text(
  doc: jsPDF,
  s: string,
  x: number,
  y: number,
  opts: { bold?: boolean; size?: number; color?: RGB; align?: "left" | "center" | "right"; italic?: boolean } = {}
) {
  doc.setFont("helvetica", opts.bold ? "bold" : opts.italic ? "italic" : "normal");
  doc.setFontSize(opts.size ?? 8);
  doc.setTextColor(...(opts.color ?? ([0, 0, 0] as RGB)));
  doc.text(s, x, y, { align: opts.align ?? "left" });
}

export function generateQuotationPdf(data: QuotationPdfData): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  let y = 30;

  // Outer border
  doc.setDrawColor(...GREY);
  doc.setLineWidth(0.6);
  doc.rect(L, y, R - L, BOTTOM - y);

  // 1. Header with Logo & Company Info
  const logo = loadLogo();
  if (logo) {
    try {
      doc.addImage(logo, "PNG", L + 12, y + 10, 52, 52);
    } catch {
      // ignore
    }
  }

  text(doc, COMPANY.name, L + 74, y + 24, { bold: true, size: 15, color: NAVY });
  text(doc, COMPANY.tagline, L + 74, y + 36, { bold: true, size: 8.5, color: GREEN });
  text(doc, COMPANY.address, L + 74, y + 48, { size: 7.2, color: [70, 70, 70] });
  text(doc, `Phone: ${COMPANY.phone} | State: ${COMPANY.stateName} (${COMPANY.stateCode})`, L + 74, y + 59, {
    size: 7.2,
    color: [70, 70, 70],
  });

  y += 72;
  doc.setDrawColor(...GREY);
  doc.line(L, y, R, y);

  // Document Title Banner
  doc.setFillColor(...TINT);
  doc.rect(L, y, R - L, 22, "F");
  text(doc, "COMMERCIAL SALES QUOTATION", (L + R) / 2, y + 15, { bold: true, size: 11, color: BLUE, align: "center" });

  y += 22;
  doc.line(L, y, R, y);

  // 2. Customer & Quotation Details
  const boxTop = y;
  const boxH = 90;

  // Left: Customer Information
  doc.setFillColor(248, 250, 252);
  doc.rect(L, boxTop, MID_L - L, 16, "F");
  text(doc, "QUOTATION PREPARED FOR", L + 6, boxTop + 11, { bold: true, size: 8, color: NAVY });
  doc.line(L, boxTop + 16, MID_L, boxTop + 16);

  text(doc, `M/s. ${data.customerName}`, L + 8, boxTop + 30, { bold: true, size: 8.5 });
  if (data.customerContactPerson) {
    text(doc, `Attn: ${data.customerContactPerson}`, L + 8, boxTop + 42, { size: 8, color: [60, 60, 60] });
  }
  if (data.customerAddress) {
    const addrLines = doc.splitTextToSize(data.customerAddress, MID_L - L - 16);
    doc.text(addrLines.slice(0, 2), L + 8, boxTop + 54);
  }
  if (data.customerGstin) {
    text(doc, `GSTIN: ${data.customerGstin}`, L + 8, boxTop + 78, { size: 7.5, bold: true });
  }

  // Right: Quotation Info
  doc.line(MID_L, boxTop, MID_L, boxTop + boxH);
  doc.setFillColor(248, 250, 252);
  doc.rect(MID_L, boxTop, R - MID_L, 16, "F");
  text(doc, "QUOTATION REFERENCE", MID_L + 6, boxTop + 11, { bold: true, size: 8, color: NAVY });
  doc.line(MID_L, boxTop + 16, R, boxTop + 16);

  text(doc, "Quote Number:", MID_L + 8, boxTop + 30, { bold: true, size: 8 });
  text(doc, data.quotationNumber, MID_L + 80, boxTop + 30, { bold: true, size: 8.5, color: BLUE });

  text(doc, "Quote Date:", MID_L + 8, boxTop + 44, { size: 8 });
  text(doc, fmtDate(data.quotationDate), MID_L + 80, boxTop + 44, { size: 8 });

  text(doc, "Validity Period:", MID_L + 8, boxTop + 58, { size: 8 });
  text(doc, data.validUntilDate ? fmtDate(data.validUntilDate) : "15 Days from issue", MID_L + 80, boxTop + 58, { size: 8 });

  text(doc, "Price Basis:", MID_L + 8, boxTop + 72, { size: 8 });
  text(doc, "Ex-Warehouse Kukatpally, Hyd", MID_L + 80, boxTop + 72, { size: 8 });

  y = boxTop + boxH;
  doc.line(L, y, R, y);

  // 3. Table Header
  const tableTop = y;
  doc.setFillColor(...TINT);
  doc.rect(L, tableTop, R - L, 20, "F");

  const cols = [
    { label: "S.No", x: L + 12, align: "center" as const },
    { label: "Product Description / Specification", x: L + 32, align: "left" as const },
    { label: "Quantity", x: R - 130, align: "right" as const },
    { label: "Unit Price (₹)", x: R - 65, align: "right" as const },
    { label: "Amount (₹)", x: R - 10, align: "right" as const },
  ];

  cols.forEach((c) => {
    text(doc, c.label, c.x, tableTop + 13, { bold: true, size: 7.8, color: NAVY, align: c.align });
  });

  y = tableTop + 20;
  doc.line(L, y, R, y);

  // Table Rows
  data.items.forEach((item, index) => {
    const rowH = 24;
    if (index % 2 === 1) {
      doc.setFillColor(252, 252, 253);
      doc.rect(L, y, R - L, rowH, "F");
    }

    text(doc, String(index + 1), L + 12, y + 15, { size: 8, align: "center" });
    const title = item.grade ? `${item.productName} (${item.grade})` : item.productName;
    text(doc, title, L + 32, y + 11, { bold: true, size: 8 });
    if (item.description) {
      text(doc, item.description, L + 32, y + 21, { size: 7, color: [80, 80, 80] });
    }

    text(doc, `${qtyFmt(item.quantity)} ${item.unit}`, R - 130, y + 15, { size: 8, align: "right" });
    text(doc, money(item.unitPrice), R - 65, y + 15, { size: 8, align: "right" });
    text(doc, money(item.lineTotal), R - 10, y + 15, { bold: true, size: 8, align: "right" });

    y += rowH;
    doc.line(L, y, R, y);
  });

  // Vertical column borders
  [L + 24, R - 145, R - 80, R].forEach((vx) => {
    doc.line(vx, tableTop, vx, y);
  });

  // 4. Totals Block
  const totalsH = 65;
  doc.setFillColor(248, 250, 252);
  doc.rect(L, y, R - L, totalsH, "F");

  // In words
  text(doc, "Grand Total in Words:", L + 8, y + 16, { bold: true, size: 7.5, color: NAVY });
  const inWords = amountInWords(data.grandTotal);
  const wordsLines = doc.splitTextToSize(inWords, R - L - 180);
  doc.text(wordsLines, L + 8, y + 28);

  // Breakdown on right
  doc.line(R - 160, y, R - 160, y + totalsH);
  text(doc, "Subtotal:", R - 150, y + 16, { size: 8 });
  text(doc, `₹ ${money(data.subtotal)}`, R - 10, y + 16, { size: 8, align: "right" });

  text(doc, `GST (${data.taxRate}%):`, R - 150, y + 30, { size: 8 });
  text(doc, `₹ ${money(data.taxAmount)}`, R - 10, y + 30, { size: 8, align: "right" });

  doc.setFillColor(...TINT);
  doc.rect(R - 160, y + 38, 160, totalsH - 38, "F");
  text(doc, "Grand Total:", R - 150, y + 54, { bold: true, size: 8.5, color: NAVY });
  text(doc, `₹ ${money(data.grandTotal)}`, R - 10, y + 54, { bold: true, size: 11, color: BLUE, align: "right" });

  y += totalsH;
  doc.line(L, y, R, y);

  // 5. Terms & Signature
  text(doc, "COMMERCIAL TERMS & CONDITIONS", L + 8, y + 15, { bold: true, size: 8, color: NAVY });
  const rawTerms =
    data.terms ||
    "1. Prices are valid for 15 days from date of issue.\n2. GST will be applicable as per prevailing statutory rates (18%).\n3. Delivery subject to stock availability and prior sale.\n4. Subject to Hyderabad jurisdiction.";
  const termsLines = doc.splitTextToSize(rawTerms, MID_L - L - 16);
  doc.text(termsLines.slice(0, 6), L + 8, y + 27);

  // Right Signatory
  doc.line(MID_L, y, MID_L, BOTTOM);
  text(doc, `For ${COMPANY.name}`, MID_L + 20, y + 25, { bold: true, size: 8.5, color: NAVY });
  text(doc, "Authorized Sales Representative", MID_L + 20, BOTTOM - 18, { bold: true, size: 7.5 });

  drawFooter(doc);

  return doc;
}
