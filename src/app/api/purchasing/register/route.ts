import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { buildRegisterWorkbook } from "@/lib/register-export";
import { PO_INCLUDE, poGrnMatch } from "@/lib/po-data";
import { xlsxResponse, parseDate } from "@/lib/doc-totals";

const LABEL: Record<string, string> = { DRAFT: "Draft", ISSUED: "Issued", PARTIALLY_RECEIVED: "Partly Received", COMPLETED: "Completed", CANCELLED: "Cancelled" };
const PAY: Record<string, string> = { UNPAID: "Unpaid", PARTIALLY_PAID: "Part Paid", PAID: "Paid" };

/** Purchase Register: one row per PO with payment and GRN-match columns. ?from=&to= (PO date). */
export async function GET(request: Request) {
  const user = await requireModule(request, "purchasing");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const sp = new URL(request.url).searchParams;
  const from = parseDate(sp.get("from"));
  const to = parseDate(sp.get("to"));
  if (to) to.setHours(23, 59, 59, 999);
  const pos = await prisma.purchaseOrder.findMany({
    where: { ...(from || to ? { orderDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}) },
    orderBy: { orderDate: "asc" },
    include: PO_INCLUDE,
  });
  const now = Date.now();
  const rows = pos.map((po, i) => {
    const m = poGrnMatch(po);
    const due = Math.max(po.totalAmount - po.paidAmount, 0);
    return {
      sr: i + 1,
      poNumber: po.poNumber,
      orderDate: po.orderDate,
      supplier: po.supplier.name,
      gstin: po.supplier.gstin || "",
      location: [po.supplier.city, po.supplier.state, po.supplier.country].filter(Boolean).join(", "),
      supplierRef: po.supplierQuotationRef || "",
      items: po.items.map((it) => `${it.description} – ${it.quantity} ${it.unit} @ ${it.unitPrice}`).join("\n"),
      taxable: po.taxableAmount,
      cgst: po.cgstAmount,
      sgst: po.sgstAmount,
      igst: po.igstAmount,
      freight: po.freightAmount,
      total: po.totalAmount,
      paid: po.paidAmount,
      due,
      dueDate: po.paymentDueDate,
      overdue: due > 0 && po.paymentDueDate && po.paymentDueDate.getTime() < now ? "OVERDUE" : "",
      payStatus: PAY[po.paymentStatus] || po.paymentStatus,
      status: LABEL[po.status] || po.status,
      grns: po.goodsReceiptNotes.map((g) => g.grnNumber).join(", "),
      orderedQty: m.orderedQty,
      receivedQty: m.receivedQty,
      receivedValue: m.receivedValue,
      match: m.overall === "RECEIVED" ? "Fully received" : m.overall === "PARTIAL" ? "Partly received" : "Pending",
      grnRemarks: m.grnRemarks,
    };
  });
  const sum = (k: "total" | "paid" | "due") => rows.reduce((a, r) => a + r[k], 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const buf = await buildRegisterWorkbook({
    sheetName: "Purchase Register",
    title: "PURCHASE REGISTER",
    note: `MSB PHARMACHEM. ${from || to ? `PO date ${from ? from.toLocaleDateString("en-IN") : "start"} to ${to ? to.toLocaleDateString("en-IN") : "today"}. ` : ""}Generated ${new Date().toLocaleString("en-IN")}.`,
    summary: `POs: ${rows.length}   |   PO Value: Rs. ${sum("total")}   |   Paid: Rs. ${sum("paid")}   |   Due: Rs. ${sum("due")}`,
    columns: [
      { header: "Sr", key: "sr", width: 5, type: "int" },
      { header: "PO No.", key: "poNumber", width: 20 },
      { header: "PO Date", key: "orderDate", width: 11, type: "date" },
      { header: "Supplier", key: "supplier", width: 28 },
      { header: "Supplier GSTIN", key: "gstin", width: 17 },
      { header: "Location", key: "location", width: 20 },
      { header: "Supplier Quotation / PI", key: "supplierRef", width: 18 },
      { header: "Materials (Qty @ Rate)", key: "items", width: 40, type: "longtext" },
      { header: "Taxable Value", key: "taxable", width: 13, type: "money" },
      { header: "CGST", key: "cgst", width: 11, type: "money" },
      { header: "SGST", key: "sgst", width: 11, type: "money" },
      { header: "IGST", key: "igst", width: 11, type: "money" },
      { header: "Freight / Other", key: "freight", width: 11, type: "money" },
      { header: "PO Total", key: "total", width: 13, type: "money" },
      { header: "Paid", key: "paid", width: 13, type: "money" },
      { header: "Due", key: "due", width: 13, type: "money" },
      { header: "Payment Due Date", key: "dueDate", width: 12, type: "date" },
      { header: "Overdue", key: "overdue", width: 10 },
      { header: "Payment Status", key: "payStatus", width: 11 },
      { header: "PO Status", key: "status", width: 14 },
      { header: "GRN No(s).", key: "grns", width: 22 },
      { header: "Ordered Qty", key: "orderedQty", width: 11, type: "qty" },
      { header: "Received Qty (GRN)", key: "receivedQty", width: 11, type: "qty" },
      { header: "Received Value", key: "receivedValue", width: 13, type: "money" },
      { header: "PO vs GRN", key: "match", width: 15 },
      { header: "GRN Remarks", key: "grnRemarks", width: 30, type: "longtext" },
    ],
    rows,
    freezeColumns: 2,
  });
  return xlsxResponse(buf, `MSB_Purchase_Register_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
