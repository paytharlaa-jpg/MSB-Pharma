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
const MID_R = 302;
const BOTTOM = 790;

export interface PoPdfData {
  poNumber: string;
  orderDate: Date;
  expectedDeliveryDate: Date | null;
  supplierName: string;
  supplierAddress: string | null;
  supplierPhone: string | null;
  supplierEmail: string | null;
  supplierGstin: string | null;
  paymentTerms: string | null;
  notes: string | null;
  totalAmount: number;
  items: Array<{
    productName: string;
    sku: string;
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

export function generatePoPdf(data: PoPdfData): jsPDF {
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
      // ignore logo error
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
  text(doc, "PURCHASE ORDER (PO)", (L + R) / 2, y + 15, { bold: true, size: 11, color: BLUE, align: "center" });

  y += 22;
  doc.line(L, y, R, y);

  // 2. PO Details & Supplier Info split boxes
  const boxTop = y;
  const boxH = 90;

  // Left: Supplier Details
  doc.setFillColor(248, 250, 252);
  doc.rect(L, boxTop, MID_L - L, 16, "F");
  text(doc, "SUPPLIER / VENDOR DETAILS", L + 6, boxTop + 11, { bold: true, size: 8, color: NAVY });
  doc.line(L, boxTop + 16, MID_L, boxTop + 16);

  text(doc, `M/s. ${data.supplierName}`, L + 8, boxTop + 30, { bold: true, size: 8.5 });
  if (data.supplierAddress) {
    const addrLines = doc.splitTextToSize(data.supplierAddress, MID_L - L - 16);
    doc.text(addrLines.slice(0, 2), L + 8, boxTop + 43);
  }
  if (data.supplierPhone) text(doc, `Phone: ${data.supplierPhone}`, L + 8, boxTop + 65, { size: 7.5 });
  if (data.supplierGstin) text(doc, `GSTIN: ${data.supplierGstin}`, L + 8, boxTop + 77, { size: 7.5, bold: true });

  // Right: PO Meta Details
  doc.line(MID_L, boxTop, MID_L, boxTop + boxH);
  doc.setFillColor(248, 250, 252);
  doc.rect(MID_L, boxTop, R - MID_L, 16, "F");
  text(doc, "PURCHASE ORDER DETAILS", MID_L + 6, boxTop + 11, { bold: true, size: 8, color: NAVY });
  doc.line(MID_L, boxTop + 16, R, boxTop + 16);

  text(doc, "PO Number:", MID_L + 8, boxTop + 30, { bold: true, size: 8 });
  text(doc, data.poNumber, MID_L + 80, boxTop + 30, { bold: true, size: 8.5, color: BLUE });

  text(doc, "PO Date:", MID_L + 8, boxTop + 44, { size: 8 });
  text(doc, fmtDate(data.orderDate), MID_L + 80, boxTop + 44, { size: 8 });

  text(doc, "Delivery Date:", MID_L + 8, boxTop + 58, { size: 8 });
  text(doc, data.expectedDeliveryDate ? fmtDate(data.expectedDeliveryDate) : "Earliest Available", MID_L + 80, boxTop + 58, { size: 8 });

  text(doc, "Payment Terms:", MID_L + 8, boxTop + 72, { size: 8 });
  text(doc, data.paymentTerms || "30 Days from receipt", MID_L + 80, boxTop + 72, { size: 8 });

  y = boxTop + boxH;
  doc.line(L, y, R, y);

  // 3. Items Table Header
  const tableTop = y;
  doc.setFillColor(...TINT);
  doc.rect(L, tableTop, R - L, 20, "F");

  const cols = [
    { label: "S.No", x: L + 12, align: "center" as const },
    { label: "Item Description & Specification", x: L + 32, align: "left" as const },
    { label: "SKU / Code", x: L + 280, align: "left" as const },
    { label: "Quantity", x: R - 130, align: "right" as const },
    { label: "Unit Rate (₹)", x: R - 65, align: "right" as const },
    { label: "Total (₹)", x: R - 10, align: "right" as const },
  ];

  cols.forEach((c) => {
    text(doc, c.label, c.x, tableTop + 13, { bold: true, size: 7.8, color: NAVY, align: c.align });
  });

  y = tableTop + 20;
  doc.line(L, y, R, y);

  // Table Rows
  data.items.forEach((item, index) => {
    const rowH = 22;
    if (index % 2 === 1) {
      doc.setFillColor(252, 252, 253);
      doc.rect(L, y, R - L, rowH, "F");
    }

    text(doc, String(index + 1), L + 12, y + 14, { size: 8, align: "center" });
    const title = item.grade ? `${item.productName} (${item.grade})` : item.productName;
    text(doc, title, L + 32, y + 14, { bold: true, size: 8 });
    text(doc, item.sku, L + 280, y + 14, { size: 7.5, color: [60, 60, 60] });
    text(doc, `${qtyFmt(item.quantity)} ${item.unit}`, R - 130, y + 14, { size: 8, align: "right" });
    text(doc, money(item.unitPrice), R - 65, y + 14, { size: 8, align: "right" });
    text(doc, money(item.lineTotal), R - 10, y + 14, { bold: true, size: 8, align: "right" });

    y += rowH;
    doc.line(L, y, R, y);
  });

  // Vertical column borders
  [L + 24, L + 270, R - 145, R - 80, R].forEach((vx) => {
    doc.line(vx, tableTop, vx, y);
  });

  // 4. Totals & Words
  const totalsH = 50;
  doc.setFillColor(248, 250, 252);
  doc.rect(L, y, R - L, totalsH, "F");

  // Amount in words
  text(doc, "Total Amount in Words:", L + 8, y + 16, { bold: true, size: 7.5, color: NAVY });
  const inWords = amountInWords(data.totalAmount);
  const wordsLines = doc.splitTextToSize(inWords, R - L - 180);
  doc.text(wordsLines, L + 8, y + 28);

  // Grand Total box
  doc.line(R - 160, y, R - 160, y + totalsH);
  doc.setFillColor(...TINT);
  doc.rect(R - 160, y, 160, totalsH, "F");

  text(doc, "Total Order Value:", R - 150, y + 20, { bold: true, size: 8, color: NAVY });
  text(doc, `₹ ${money(data.totalAmount)}`, R - 10, y + 36, { bold: true, size: 12, color: BLUE, align: "right" });

  y += totalsH;
  doc.line(L, y, R, y);

  // 5. Terms & Signatures
  const bottomBoxH = BOTTOM - y;
  const termsW = MID_L - L;

  // Left: Instructions / Notes
  text(doc, "INSTRUCTIONS & COMPLIANCE REQUIREMENTS", L + 8, y + 15, { bold: true, size: 8, color: NAVY });
  const instructions = [
    "1. Material must strictly comply with IP/BP/USP pharmacopoeial specifications.",
    "2. Certificate of Analysis (COA) & MSDS must accompany each consignment.",
    "3. Batch number, manufacturing & expiry dates must be clearly marked on all containers.",
    "4. Subject to QC inspection & QA release at our Kukatpally warehouse.",
    "5. Please send invoice copies along with dispatch consignment.",
  ];
  let ty = y + 28;
  instructions.forEach((ins) => {
    text(doc, ins, L + 8, ty, { size: 7, color: [60, 60, 60] });
    ty += 11;
  });

  // Right: Signature
  doc.line(MID_L, y, MID_L, BOTTOM);
  text(doc, `For ${COMPANY.name}`, MID_L + 20, y + 25, { bold: true, size: 8.5, color: NAVY });
  text(doc, "Authorized Commercial Signatory", MID_L + 20, BOTTOM - 18, { bold: true, size: 7.5 });

  // System Footer
  drawFooter(doc);

  return doc;
}
