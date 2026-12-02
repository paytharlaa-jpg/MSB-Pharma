import jsPDF from "jspdf";
import { COMPANY } from "./company";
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

export interface ChallanPdfData {
  challanNumber: string;
  deliveryDate: Date;
  customerName: string;
  customerAddress: string | null;
  customerPhone: string | null;
  customerGstin: string | null;
  vehicleNumber: string | null;
  driverName: string | null;
  driverPhone: string | null;
  transporterName: string | null;
  lrNumber: string | null;
  dispatchDetails: string | null;
  notes: string | null;
  /** Company details from Settings > Company Profile (falls back to the defaults). */
  company?: { name?: string; address?: string; phone?: string; email?: string; gstin?: string } | null;
  /** Tax invoice this dispatch is against (printed as a strip under the transport details). */
  invoice?: {
    number: string;
    date: Date;
    poReference?: string | null;
    ewayBillNumber?: string | null;
    placeOfSupply?: string | null;
    grandTotal: number;
  } | null;
  items: Array<{
    productName: string;
    sku: string;
    batchNumber?: string | null;
    quantity: number;
    unit: string;
  }>;
}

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

export function generateChallanPdf(data: ChallanPdfData): jsPDF {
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

  const co = data.company || {};
  const coName = co.name || COMPANY.name;
  text(doc, coName, L + 74, y + 24, { bold: true, size: 15, color: NAVY });
  text(doc, COMPANY.tagline, L + 74, y + 36, { bold: true, size: 8.5, color: GREEN });
  text(doc, doc.splitTextToSize(co.address || COMPANY.address, R - L - 84)[0] || "", L + 74, y + 48, { size: 7.2, color: [70, 70, 70] });
  const contactLine = [
    `Phone: ${co.phone || COMPANY.phone}`,
    co.email ? `Email: ${co.email}` : "",
    co.gstin ? `GSTIN: ${co.gstin}` : `State: ${COMPANY.stateName} (${COMPANY.stateCode})`,
  ]
    .filter(Boolean)
    .join("  |  ");
  text(doc, contactLine, L + 74, y + 59, { size: 7.2, color: [70, 70, 70] });

  y += 72;
  doc.setDrawColor(...GREY);
  doc.line(L, y, R, y);

  // Document Title Banner
  doc.setFillColor(...TINT);
  doc.rect(L, y, R - L, 22, "F");
  text(doc, "DELIVERY CHALLAN / DISPATCH SLIP", (L + R) / 2, y + 15, { bold: true, size: 11, color: BLUE, align: "center" });

  y += 22;
  doc.line(L, y, R, y);

  // 2. Consignee & Transport Split
  const boxTop = y;
  const boxH = 105;

  // Left: Consignee Details
  doc.setFillColor(248, 250, 252);
  doc.rect(L, boxTop, MID_L - L, 16, "F");
  text(doc, "CONSIGNEE / DELIVER TO", L + 6, boxTop + 11, { bold: true, size: 8, color: NAVY });
  doc.line(L, boxTop + 16, MID_L, boxTop + 16);

  text(doc, `M/s. ${data.customerName}`, L + 8, boxTop + 30, { bold: true, size: 8.5 });
  if (data.customerAddress) {
    const addrLines = doc.splitTextToSize(data.customerAddress, MID_L - L - 16);
    doc.text(addrLines.slice(0, 3), L + 8, boxTop + 43);
  }
  if (data.customerPhone) text(doc, `Phone: ${data.customerPhone}`, L + 8, boxTop + 78, { size: 7.5 });
  if (data.customerGstin) text(doc, `GSTIN: ${data.customerGstin}`, L + 8, boxTop + 90, { size: 7.5, bold: true });

  // Right: Challan & Transport Details
  doc.line(MID_L, boxTop, MID_L, boxTop + boxH);
  doc.setFillColor(248, 250, 252);
  doc.rect(MID_L, boxTop, R - MID_L, 16, "F");
  text(doc, "CHALLAN & TRANSPORT DETAILS", MID_L + 6, boxTop + 11, { bold: true, size: 8, color: NAVY });
  doc.line(MID_L, boxTop + 16, R, boxTop + 16);

  text(doc, "Challan Number:", MID_L + 8, boxTop + 30, { bold: true, size: 8 });
  text(doc, data.challanNumber, MID_L + 85, boxTop + 30, { bold: true, size: 8.5, color: BLUE });

  text(doc, "Dispatch Date:", MID_L + 8, boxTop + 44, { size: 8 });
  text(doc, fmtDate(data.deliveryDate), MID_L + 85, boxTop + 44, { size: 8 });

  text(doc, "Vehicle Number:", MID_L + 8, boxTop + 58, { size: 8 });
  text(doc, data.vehicleNumber || "NOT SPECIFIED", MID_L + 85, boxTop + 58, { size: 8, bold: true });

  text(doc, "Driver Details:", MID_L + 8, boxTop + 72, { size: 8 });
  const driverText = [data.driverName, data.driverPhone ? `(Ph: ${data.driverPhone})` : null].filter(Boolean).join(" ");
  text(doc, driverText || "NOT SPECIFIED", MID_L + 85, boxTop + 72, { size: 8 });

  text(doc, "Transporter / LR:", MID_L + 8, boxTop + 86, { size: 8 });
  const transText = [data.transporterName, data.lrNumber ? `LR: ${data.lrNumber}` : null].filter(Boolean).join(" - ");
  text(doc, transText || "Direct Dedicated Surface", MID_L + 85, boxTop + 86, { size: 8 });

  y = boxTop + boxH;
  doc.line(L, y, R, y);

  // 2b. Against Tax Invoice
  if (data.invoice) {
    const inv = data.invoice;
    const stripH = 38;
    doc.setFillColor(248, 250, 252);
    doc.rect(L, y, R - L, 14, "F");
    text(doc, "AGAINST TAX INVOICE", L + 6, y + 10, { bold: true, size: 8, color: NAVY });
    doc.line(L, y + 14, R, y + 14);
    const cells = [
      { label: "Invoice No. & Date", value: `${inv.number} / ${fmtDate(inv.date)}` },
      { label: "Buyer PO Ref.", value: inv.poReference || "-" },
      { label: "E-Way Bill No.", value: inv.ewayBillNumber || "-" },
      { label: "Place of Supply", value: inv.placeOfSupply || "-" },
      { label: "Invoice Value", value: `Rs. ${Number(inv.grandTotal || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
    ];
    // Column widths (sum = R - L): invoice no. & date needs the most room
    const widths = [150, 100, 100, 85, R - L - 435];
    let x = L;
    cells.forEach((c, i) => {
      const w = widths[i];
      if (i > 0) doc.line(x, y + 14, x, y + stripH);
      text(doc, c.label, x + 6, y + 24, { size: 6.6, color: [90, 90, 90] });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.6);
      const v = doc.splitTextToSize(c.value, w - 12)[0] || "";
      text(doc, v, x + 6, y + 33, { size: 7.6, bold: true });
      x += w;
    });
    y += stripH;
    doc.line(L, y, R, y);
  }

  // 3. Table Header
  const tableTop = y;
  doc.setFillColor(...TINT);
  doc.rect(L, tableTop, R - L, 20, "F");

  const cols = [
    { label: "S.No", x: L + 12, align: "center" as const },
    { label: "Item Description & Name", x: L + 32, align: "left" as const },
    { label: "SKU / Code", x: L + 240, align: "left" as const },
    { label: "Batch Number", x: L + 340, align: "left" as const },
    { label: "Quantity Dispatched", x: R - 12, align: "right" as const },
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
    text(doc, item.productName, L + 32, y + 14, { bold: true, size: 8 });
    text(doc, item.sku, L + 240, y + 14, { size: 7.5, color: [60, 60, 60] });
    text(doc, item.batchNumber || "UNASSIGNED", L + 340, y + 14, { size: 8, bold: Boolean(item.batchNumber) });
    text(doc, `${qtyFmt(item.quantity)} ${item.unit}`, R - 12, y + 14, { bold: true, size: 8, align: "right" });

    y += rowH;
    doc.line(L, y, R, y);
  });

  // Vertical column borders
  [L + 24, L + 230, L + 330, R].forEach((vx) => {
    doc.line(vx, tableTop, vx, y);
  });

  // Total Quantity Banner
  const totalQty = data.items.reduce((s, it) => s + (it.quantity || 0), 0);
  doc.setFillColor(248, 250, 252);
  doc.rect(L, y, R - L, 24, "F");
  text(doc, `Total Items: ${data.items.length} product line(s)`, L + 12, y + 16, { size: 8 });
  text(doc, `Total Quantity: ${qtyFmt(totalQty)}`, R - 12, y + 16, { bold: true, size: 8.5, color: BLUE, align: "right" });

  y += 24;
  doc.line(L, y, R, y);

  // 4. Instructions & Declarations
  const declH = 70;
  text(doc, "DECLARATION & TRANSPORT CONDITIONS", L + 8, y + 15, { bold: true, size: 8, color: NAVY });
  const declarations = [
    "1. Goods dispatched in sound condition and sealed in accordance with pharma transit norms.",
    "2. Receiver must verify container integrity, batch numbers, and seal tags prior to signing.",
    "3. Any shortage, transit leakage or seal tamper must be endorsed on this challan copy immediately.",
    "4. Subject to Hyderabad jurisdiction.",
  ];
  let dy = y + 27;
  declarations.forEach((d) => {
    text(doc, d, L + 8, dy, { size: 7.2, color: [60, 60, 60] });
    dy += 11;
  });

  y += declH;
  doc.line(L, y, R, y);

  // 5. Dual Sign-off: Dispatcher & Receiver
  const signH = BOTTOM - y;
  doc.line(MID_L, y, MID_L, BOTTOM);

  // Left: Receiver Signatory
  text(doc, "RECEIVER'S ACKNOWLEDGEMENT", L + 12, y + 15, { bold: true, size: 8, color: NAVY });
  text(doc, "Received the above goods in good order and full quantity.", L + 12, y + 28, { size: 7.2, italic: true });
  text(doc, "Receiver Signature & Official Stamp", L + 12, BOTTOM - 18, { bold: true, size: 7.5 });

  // Right: Dispatcher Signatory
  text(doc, `For ${coName}`, MID_L + 16, y + 15, { bold: true, size: 8.5, color: NAVY });
  text(doc, "Warehouse Dispatch Manager / Quality Signatory", MID_L + 16, BOTTOM - 18, { bold: true, size: 7.5 });

  drawFooter(doc, 1);

  return doc;
}
