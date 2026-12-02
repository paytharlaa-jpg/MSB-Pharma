import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/auth";
import { buildRegisterWorkbook, RegisterColumn } from "@/lib/register-export";
import { xlsxResponse, parseDate } from "@/lib/doc-totals";
import { QC_DISPOSITIONS, RESOLUTIONS, RETURN_REASONS } from "@/lib/doc-constants";

type Def = {
  module: string;
  title: string;
  file: string;
  columns: RegisterColumn[];
  rows: (from: Date | null, to: Date | null) => Promise<Record<string, unknown>[]>;
  summary: (rows: Record<string, unknown>[]) => string;
};

const range = (field: string, from: Date | null, to: Date | null) => (from || to ? { [field]: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {});
const lines = (items: { description: string | null; quantity: number; unit: string }[]) => items.map((i) => `${i.description} – ${i.quantity} ${i.unit}`).join("\n");
const inr = (rows: Record<string, unknown>[], k: string) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const lbl = (list: { key: string; label: string }[], k: string | null) => list.find((x) => x.key === k)?.label || "";

const DEFS: Record<string, Def> = {
  quotations: {
    module: "quotations",
    title: "QUOTATION REGISTER",
    file: "Quotation_Register",
    columns: [
      { header: "Sr", key: "sr", width: 5, type: "int" },
      { header: "Quotation No.", key: "number", width: 20 },
      { header: "Date", key: "date", width: 11, type: "date" },
      { header: "Customer", key: "customer", width: 28 },
      { header: "Location", key: "location", width: 18 },
      { header: "Sales Person", key: "salesPerson", width: 16 },
      { header: "Enquiry Ref.", key: "enquiryRef", width: 16 },
      { header: "Products (Qty)", key: "items", width: 38, type: "longtext" },
      { header: "Amount", key: "taxable", width: 13, type: "money" },
      { header: "GST", key: "gst", width: 12, type: "money" },
      { header: "Freight", key: "freight", width: 10, type: "money" },
      { header: "Grand Total", key: "total", width: 14, type: "money" },
      { header: "Valid Till", key: "validTill", width: 11, type: "date" },
      { header: "Status", key: "status", width: 11 },
      { header: "Proforma / Invoice", key: "next", width: 22 },
      { header: "Remarks", key: "remarks", width: 26, type: "longtext" },
    ],
    rows: async (from, to) =>
      (
        await prisma.quotation.findMany({
          where: range("quotationDate", from, to),
          orderBy: { quotationDate: "asc" },
          include: { customer: true, items: { orderBy: { id: "asc" } }, proformas: { select: { proformaNumber: true } }, invoices: { select: { invoiceNumber: true } } },
        })
      ).map((q) => ({
        number: q.quotationNumber,
        date: q.quotationDate,
        customer: q.customer.name,
        location: [q.customer.city, q.customer.country].filter(Boolean).join(", "),
        salesPerson: q.customer.salesPerson || "",
        enquiryRef: q.enquiryRef || "",
        items: lines(q.items),
        taxable: q.subtotal,
        gst: q.taxAmount,
        freight: q.freightAmount,
        total: q.grandTotal,
        validTill: q.validUntilDate,
        status: q.status,
        next: [...q.proformas.map((p) => p.proformaNumber), ...q.invoices.map((i) => i.invoiceNumber)].join(", "),
        remarks: q.remarks || "",
      })),
    summary: (r) => `Quotations: ${r.length}   |   Value: Rs. ${inr(r, "total")}   |   Accepted: ${r.filter((x) => x.status === "ACCEPTED" || x.status === "INVOICED").length}`,
  },
  proformas: {
    module: "proformas",
    title: "PROFORMA INVOICE REGISTER",
    file: "Proforma_Register",
    columns: [
      { header: "Sr", key: "sr", width: 5, type: "int" },
      { header: "Proforma No.", key: "number", width: 22 },
      { header: "Date", key: "date", width: 11, type: "date" },
      { header: "Buyer", key: "buyer", width: 28 },
      { header: "GSTIN", key: "gstin", width: 17 },
      { header: "Place of Supply", key: "pos", width: 15 },
      { header: "Quotation", key: "quotation", width: 20 },
      { header: "Products (Qty)", key: "items", width: 38, type: "longtext" },
      { header: "Taxable", key: "taxable", width: 13, type: "money" },
      { header: "CGST", key: "cgst", width: 11, type: "money" },
      { header: "SGST", key: "sgst", width: 11, type: "money" },
      { header: "IGST", key: "igst", width: 11, type: "money" },
      { header: "Freight", key: "freight", width: 10, type: "money" },
      { header: "Total", key: "total", width: 14, type: "money" },
      { header: "Status", key: "status", width: 11 },
    ],
    rows: async (from, to) =>
      (
        await prisma.proformaInvoice.findMany({ where: range("proformaDate", from, to), orderBy: { proformaDate: "asc" }, include: { items: { orderBy: { id: "asc" } }, quotation: { select: { quotationNumber: true } } } })
      ).map((p) => ({
        number: p.proformaNumber,
        date: p.proformaDate,
        buyer: p.buyerName,
        gstin: p.buyerGstin || "",
        pos: p.placeOfSupply,
        quotation: p.quotation?.quotationNumber || "",
        items: lines(p.items),
        taxable: p.subtotal,
        cgst: p.cgstAmount,
        sgst: p.sgstAmount,
        igst: p.igstAmount,
        freight: p.freightAmount,
        total: p.grandTotal,
        status: p.status,
      })),
    summary: (r) => `Proforma invoices: ${r.length}   |   Value: Rs. ${inr(r, "total")}`,
  },
  "export-invoices": {
    module: "export-invoices",
    title: "EXPORT INVOICE REGISTER",
    file: "Export_Register",
    columns: [
      { header: "Sr", key: "sr", width: 5, type: "int" },
      { header: "Export Invoice No.", key: "number", width: 18 },
      { header: "Date", key: "date", width: 11, type: "date" },
      { header: "Packing List No.", key: "pl", width: 20 },
      { header: "Consignee", key: "consignee", width: 28 },
      { header: "Country", key: "country", width: 14 },
      { header: "Buyer Order Ref.", key: "order", width: 16 },
      { header: "Port of Loading", key: "pol", width: 16 },
      { header: "Port of Discharge", key: "pod", width: 16 },
      { header: "Incoterms", key: "inco", width: 9 },
      { header: "Products (Net kg)", key: "items", width: 38, type: "longtext" },
      { header: "Packages", key: "pkgs", width: 9, type: "int" },
      { header: "Net Wt (kg)", key: "net", width: 11, type: "qty" },
      { header: "Gross Wt (kg)", key: "gross", width: 11, type: "qty" },
      { header: "Currency", key: "cur", width: 8 },
      { header: "FOB Value", key: "fob", width: 13, type: "money" },
      { header: "Freight", key: "freight", width: 10, type: "money" },
      { header: "Insurance", key: "ins", width: 10, type: "money" },
      { header: "Total Value", key: "total", width: 13, type: "money" },
      { header: "LUT / ARN", key: "lut", width: 16 },
      { header: "Status", key: "status", width: 10 },
    ],
    rows: async (from, to) =>
      (await prisma.exportInvoice.findMany({ where: range("invoiceDate", from, to), orderBy: { invoiceDate: "asc" }, include: { items: { orderBy: { id: "asc" } } } })).map((e) => ({
        number: e.invoiceNumber,
        date: e.invoiceDate,
        pl: e.packingListNumber || "",
        consignee: e.consigneeName,
        country: e.consigneeCountry || e.finalDestination || "",
        order: e.buyerOrderRef || "",
        pol: e.portOfLoading || "",
        pod: e.portOfDischarge || "",
        inco: e.incoterms || "",
        items: e.items.map((i) => `${i.description} – ${i.netWeight} kg${i.batchNumber ? ` (B.No. ${i.batchNumber})` : ""}`).join("\n"),
        pkgs: e.totalPackages,
        net: e.totalNetWeight,
        gross: e.totalGrossWeight,
        cur: e.currency,
        fob: e.fobValue,
        freight: e.freight,
        ins: e.insurance,
        total: e.totalValue,
        lut: e.lutArn || "",
        status: e.status,
      })),
    summary: (r) => `Export invoices: ${r.length}   |   Packages: ${r.reduce((a, x) => a + (Number(x.pkgs) || 0), 0)}   |   Net weight: ${inr(r, "net")} kg`,
  },
  "sales-returns": {
    module: "sales-returns",
    title: "SALES RETURN REGISTER",
    file: "Sales_Return_Register",
    columns: [
      { header: "Sr", key: "sr", width: 5, type: "int" },
      { header: "Return No.", key: "number", width: 20 },
      { header: "Date", key: "date", width: 11, type: "date" },
      { header: "Customer", key: "customer", width: 28 },
      { header: "GSTIN", key: "gstin", width: 17 },
      { header: "Original Invoice", key: "invoice", width: 22 },
      { header: "Return Type", key: "type", width: 9 },
      { header: "Products (Qty, Batch)", key: "items", width: 38, type: "longtext" },
      { header: "Reasons", key: "reasons", width: 24, type: "longtext" },
      { header: "Taxable", key: "taxable", width: 13, type: "money" },
      { header: "CGST", key: "cgst", width: 11, type: "money" },
      { header: "SGST", key: "sgst", width: 11, type: "money" },
      { header: "IGST", key: "igst", width: 11, type: "money" },
      { header: "Total", key: "total", width: 13, type: "money" },
      { header: "QC Disposition", key: "qc", width: 16 },
      { header: "Resolution", key: "resolution", width: 16 },
      { header: "Credit Note / Ref.", key: "cn", width: 16 },
    ],
    rows: async (from, to) =>
      (await prisma.salesReturn.findMany({ where: range("returnDate", from, to), orderBy: { returnDate: "asc" }, include: { items: { orderBy: { id: "asc" } }, invoice: { select: { invoiceNumber: true } } } })).map((s) => {
        let reasons: string[] = [];
        try {
          reasons = JSON.parse(s.reasons);
        } catch {
          reasons = [];
        }
        return {
          number: s.returnNumber,
          date: s.returnDate,
          customer: s.customerName,
          gstin: s.customerGstin || "",
          invoice: s.invoice?.invoiceNumber || s.originalInvoiceRef || "",
          type: s.returnType === "FULL" ? "Full" : "Partial",
          items: s.items.map((i) => `${i.description} – ${i.quantity} ${i.unit}${i.batchNumber ? ` (B.No. ${i.batchNumber})` : ""}`).join("\n"),
          reasons: reasons.map((k) => lbl(RETURN_REASONS, k) || k).join(", "),
          taxable: s.taxableAmount,
          cgst: s.cgstAmount,
          sgst: s.sgstAmount,
          igst: s.igstAmount,
          total: s.totalAmount,
          qc: lbl(QC_DISPOSITIONS, s.qcDisposition),
          resolution: lbl(RESOLUTIONS, s.resolution),
          cn: s.creditNoteRef || "",
        };
      }),
    summary: (r) => `Returns: ${r.length}   |   Value: Rs. ${inr(r, "total")}`,
  },
};

/** Register downloads for the new documents: /api/registers/<type>?from=&to= */
export async function GET(request: Request, { params }: { params: Promise<{ type: string }> }) {
  const def = DEFS[(await params).type];
  if (!def) return NextResponse.json({ error: "Unknown register" }, { status: 404 });
  const user = await requireModule(request, def.module);
  if (!user) {
    const reportsUser = await requireModule(request, "reports");
    if (!reportsUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const sp = new URL(request.url).searchParams;
  const from = parseDate(sp.get("from"));
  const to = parseDate(sp.get("to"));
  if (to) to.setHours(23, 59, 59, 999);
  const rows = (await def.rows(from, to)).map((r, i) => ({ ...r, sr: i + 1 }));
  const buf = await buildRegisterWorkbook({
    sheetName: def.title.replace(/\b\w+/g, (w) => w[0] + w.slice(1).toLowerCase()).slice(0, 31),
    title: def.title,
    note: `MSB PHARMACHEM. ${from || to ? `Period ${from ? from.toLocaleDateString("en-IN") : "start"} to ${to ? to.toLocaleDateString("en-IN") : "today"}. ` : ""}Generated ${new Date().toLocaleString("en-IN")}.`,
    summary: def.summary(rows),
    columns: def.columns,
    rows,
    freezeColumns: 2,
  });
  return xlsxResponse(buf, `MSB_${def.file}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
