import { DocPdf, companyLines, money, qty, dmy, my, Line, BLUE, GREEN, TINT, L, R } from "./doc-pdf";
import { InvoiceProfile } from "./invoice-profile";
import { amountInWords } from "./invoice-input";

const v = (s: string | null | undefined) => (s && String(s).trim() ? String(s).trim() : "");
const stateLabel = (pos: string | null | undefined) => {
  if (!pos) return "";
  const [code, ...name] = pos.split("-");
  return name.length ? `${name.join("-")} (${code})` : pos;
};

/** Amount in words for any currency ("US Dollars … and … Cents Only"). */
export function currencyWords(amount: number, currency: string) {
  const names: Record<string, [string, string]> = {
    INR: ["Rupees", "Paise"],
    USD: ["US Dollars", "Cents"],
    EUR: ["Euros", "Cents"],
    GBP: ["Pounds Sterling", "Pence"],
    AED: ["UAE Dirhams", "Fils"],
  };
  const [major, minor] = names[currency] ?? [currency, "Cents"];
  return amountInWords(amount).replace(/^Rupees/, major).replace(/Paise/, minor);
}

export function gstTotals(items: { taxable: number; gstRate: number }[], placeOfSupply: string) {
  const intra = (placeOfSupply || "36").slice(0, 2) === "36";
  const tax = items.reduce((s, i) => s + (i.taxable * i.gstRate) / 100, 0);
  return { cgst: intra ? tax / 2 : 0, sgst: intra ? tax / 2 : 0, igst: intra ? 0 : tax };
}

// ---------------------------------------------------------------------------------------------
// Quotation & Proforma Invoice (same layout family; quotation uses the sales email)
// ---------------------------------------------------------------------------------------------
export interface SalesDocItem {
  description: string | null;
  specification?: string | null;
  casNumber?: string | null;
  hsnCode?: string | null;
  packing?: string | null;
  quantity: number;
  unit: string;
  unitPrice: number;
  gstRate: number;
}

export interface SalesDocData {
  kind: "QUOTATION" | "PROFORMA";
  number: string;
  date: Date;
  enquiryRef?: string | null;
  validity?: string | null;
  placeOfSupply: string;
  leadTime?: string | null;
  buyerName: string;
  buyerAddress?: string | null;
  buyerState?: string | null;
  buyerGstin?: string | null;
  buyerDrugLicence?: string | null;
  buyerContact?: string | null;
  consigneeSame?: boolean;
  consigneeName?: string | null;
  consigneeAddress?: string | null;
  consigneeState?: string | null;
  consigneeGstin?: string | null;
  consigneeContact?: string | null;
  paymentTerms?: string | null;
  deliveryTerms?: string | null;
  modeOfTransport?: string | null;
  freightTerms?: string | null;
  freightAmount: number;
  remarks?: string | null;
  terms?: string | null;
  items: SalesDocItem[];
}

export function renderSalesDoc(d: SalesDocData, p: InvoiceProfile): ArrayBuffer {
  const isQ = d.kind === "QUOTATION";
  const email = p.salesEmail || p.email;
  const pdf = new DocPdf(p, email);
  pdf.header(
    isQ ? "QUOTATION" : "PROFORMA INVOICE",
    isQ ? "(Commercial Offer – Prices, GST and terms as stated below)" : "(Domestic – Not a Tax Invoice – Issued for Advance Payment / Order Confirmation)"
  );
  pdf.twoBoxes(
    { heading: "SELLER", lines: companyLines(p, email, { state: true, licence: true }) },
    {
      lines: [
        { label: isQ ? "Quotation No.:" : "Proforma Invoice No.:", text: d.number },
        { label: isQ ? "Quotation Date:" : "Proforma Invoice Date:", text: dmy(d.date) },
        { label: "Buyer's Enquiry / PO No. & Date:", text: v(d.enquiryRef) },
        { label: isQ ? "Valid Till:" : "Validity of Offer:", text: v(d.validity) },
        { label: "Place of Supply:", text: stateLabel(d.placeOfSupply) },
        { label: "Estimated Dispatch / Lead Time:", text: v(d.leadTime) },
      ],
    }
  );
  const buyer: Line[] = [
    { text: d.buyerName, bold: true, size: 8.4 },
    { text: v(d.buyerAddress) || " " },
    { label: "State & Code:", text: v(d.buyerState) || stateLabel(d.placeOfSupply) },
    { label: "GSTIN:", text: v(d.buyerGstin) + (d.buyerDrugLicence ? `   Drug Licence No.: ${d.buyerDrugLicence}` : "") },
    { label: "Contact / Tel / Email:", text: v(d.buyerContact) },
  ];
  const same = d.consigneeSame !== false;
  const consignee: Line[] = same
    ? [{ text: "Same as Buyer", bold: true, size: 8.4 }, { text: v(d.buyerAddress) || " " }]
    : [
        { text: v(d.consigneeName), bold: true, size: 8.4 },
        { text: v(d.consigneeAddress) || " " },
        { label: "State & Code:", text: v(d.consigneeState) + (d.consigneeGstin ? `   GSTIN: ${d.consigneeGstin}` : "") },
        { label: "Contact at Delivery Point:", text: v(d.consigneeContact) },
      ];
  pdf.twoBoxes({ heading: "BUYER (BILL TO)", lines: buyer }, { heading: "CONSIGNEE (SHIP TO)", lines: consignee });
  pdf.strip([
    { heading: "Payment Terms", value: v(d.paymentTerms) },
    { heading: "Delivery Terms", value: v(d.deliveryTerms) },
    { heading: "Mode of Transport", value: v(d.modeOfTransport) },
    { heading: "Freight", value: v(d.freightTerms) },
  ]);

  const rows = d.items.map((it, i) => {
    const amount = it.quantity * it.unitPrice;
    const desc = [v(it.description), v(it.specification)].filter(Boolean).join(", ") + (it.casNumber ? `\nCAS No.: ${it.casNumber}` : "");
    return [String(i + 1), desc, v(it.hsnCode), v(it.packing), qty(it.quantity), it.unit, money(it.unitPrice), `${it.gstRate}%`, money(amount)];
  });
  pdf.table(
    [
      { h: ["Sl"], w: 20, a: "center" },
      { h: ["Description of Goods", "Grade, Specification & CAS No."], w: 150 },
      { h: ["HSN", "Code"], w: 46, a: "center" },
      { h: ["Packing"], w: 56, a: "center" },
      { h: ["Quantity"], w: 52, a: "right" },
      { h: ["UoM"], w: 34, a: "center" },
      { h: ["Rate (Rs.)"], w: 56, a: "right" },
      { h: ["GST %"], w: 40, a: "center" },
      { h: ["Amount (Rs.)"], w: 72, a: "right" },
    ],
    rows,
    3
  );
  const sub = d.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  const g = gstTotals(
    d.items.map((i) => ({ taxable: i.quantity * i.unitPrice, gstRate: i.gstRate })),
    d.placeOfSupply
  );
  const total = sub + g.cgst + g.sgst + g.igst + (d.freightAmount || 0);
  pdf.totals(
    [
      { label: "SUB TOTAL (Rs.)", value: money(sub) },
      { label: "CGST (Rs.)", value: money(g.cgst) },
      { label: "SGST / UTGST (Rs.)", value: money(g.sgst) },
      { label: "IGST (Rs.)", value: money(g.igst) },
      { label: "Freight / Packing / Other Charges (Rs.)", value: money(d.freightAmount) },
      { label: isQ ? "TOTAL QUOTATION VALUE (Rs.)" : "TOTAL PROFORMA INVOICE VALUE (Rs.)", value: money(total), strong: true },
    ],
    300
  );
  pdf.box("", [{ label: "Amount in Words:", text: amountInWords(total) }]);
  if (v(d.remarks)) pdf.box("REMARKS", [{ text: v(d.remarks) }]);
  const terms = v(d.terms) || (isQ ? p.quotationTerms : p.proformaTerms);
  pdf.bankAndTerms(
    [
      { label: "Beneficiary:", text: p.bankAccountName || p.companyName },
      { label: "Bank & Branch:", text: v(p.bankName) },
      { label: `A/C No. (${p.bankAccountType || "Current"}):`, text: v(p.bankAccountNo) },
      { label: "IFSC:", text: v(p.bankIfsc) },
    ],
    "TERMS & CONDITIONS",
    terms
  );
  pdf.signatures(["PREPARED BY", "BUYER'S ACCEPTANCE / SEAL", "Authorised Signatory"]);
  return pdf.output();
}

// ---------------------------------------------------------------------------------------------
// Purchase Order
// ---------------------------------------------------------------------------------------------
export interface PoDocData {
  poNumber: string;
  orderDate: Date;
  supplierQuotationRef?: string | null;
  quotationValidTill?: Date | null;
  requiredDeliveryDate?: Date | null;
  customerOrderRef?: string | null;
  placeOfSupply: string;
  reverseCharge: string;
  supplier: { name: string; address?: string | null; city?: string | null; state?: string | null; gstin?: string | null; pan?: string | null; drugLicenceNo?: string | null; contactPerson?: string | null; phone?: string | null; email?: string | null };
  deliverToAddress?: string | null;
  deliveryState?: string | null;
  deliveryContact?: string | null;
  paymentTerms?: string | null;
  deliveryTerms?: string | null;
  modeOfTransport?: string | null;
  freightTerms?: string | null;
  freightAmount: number;
  roundOff: number;
  terms?: string | null;
  items: { description: string; specification?: string | null; casNumber?: string | null; hsnCode?: string | null; packing?: string | null; quantity: number; unit: string; unitPrice: number; gstRate: number }[];
}

export function renderPurchaseOrder(d: PoDocData, p: InvoiceProfile): ArrayBuffer {
  const email = p.purchaseEmail || p.email;
  const pdf = new DocPdf(p, email);
  pdf.header("PURCHASE ORDER", "(Tax Purchase Order – GST Details Included)");
  const buyer = companyLines(p, email, { state: true, iec: true, licence: true });
  pdf.twoBoxes(
    { heading: "BUYER (BILL TO)", lines: buyer },
    {
      lines: [
        { label: "PO No.:", text: d.poNumber },
        { label: "PO Date:", text: dmy(d.orderDate) },
        { label: "Supplier Quotation / PI No. & Date:", text: v(d.supplierQuotationRef) },
        { label: "Quotation Valid Till:", text: dmy(d.quotationValidTill) },
        { label: "Required Delivery Date:", text: dmy(d.requiredDeliveryDate) },
        { label: "Against Customer Order / Ref.:", text: v(d.customerOrderRef) },
        { label: "Place of Supply:", text: stateLabel(d.placeOfSupply) },
        { label: "Reverse Charge Applicable:", text: d.reverseCharge || "No" },
      ],
    }
  );
  const s = d.supplier;
  pdf.twoBoxes(
    {
      heading: "SUPPLIER (VENDOR)",
      lines: [
        { text: s.name, bold: true, size: 8.4 },
        { text: [v(s.address), v(s.city), v(s.state)].filter(Boolean).join(", ") || " " },
        { label: "GSTIN:", text: v(s.gstin) + (s.pan ? `   PAN: ${s.pan}` : "") },
        { label: "State / Code:", text: v(s.state) },
        { label: "Drug / Mfg. Licence No.:", text: v(s.drugLicenceNo) },
        { label: "Contact Person / Tel / Email:", text: [v(s.contactPerson), v(s.phone), v(s.email)].filter(Boolean).join(" / ") },
      ],
    },
    {
      heading: "DELIVER TO (SHIP TO)",
      lines: [
        { text: p.companyName, bold: true, size: 8.4 },
        { text: v(d.deliverToAddress) || p.address },
        { label: "Delivery State / Code:", text: stateLabel(d.deliveryState) || "Telangana (36)" },
        { label: "Contact at Delivery Point:", text: v(d.deliveryContact) },
      ],
    }
  );
  pdf.strip([
    { heading: "Payment Terms", value: v(d.paymentTerms) },
    { heading: "Delivery Terms", value: v(d.deliveryTerms) },
    { heading: "Mode of Transport", value: v(d.modeOfTransport) },
    { heading: "Freight", value: v(d.freightTerms) },
  ]);
  const rows = d.items.map((it, i) => {
    const taxable = it.quantity * it.unitPrice;
    const gst = (taxable * it.gstRate) / 100;
    const desc = [v(it.description), v(it.specification)].filter(Boolean).join(", ") + `\nCAS No.: ${v(it.casNumber)}`;
    return [String(i + 1), desc, v(it.hsnCode), v(it.packing), qty(it.quantity), it.unit, money(it.unitPrice), money(taxable), `${it.gstRate}%`, money(gst), money(taxable + gst)];
  });
  pdf.table(
    [
      { h: ["Sl"], w: 18, a: "center" },
      { h: ["Description of Goods", "Grade, Specification & CAS No."], w: 120 },
      { h: ["HSN Code"], w: 40, a: "center" },
      { h: ["Packing"], w: 44, a: "center" },
      { h: ["Quantity"], w: 40, a: "right" },
      { h: ["UoM"], w: 26, a: "center" },
      { h: ["Rate (Rs.)"], w: 44, a: "right" },
      { h: ["Taxable", "Value (Rs.)"], w: 52, a: "right" },
      { h: ["GST %"], w: 30, a: "center" },
      { h: ["GST Amt", "(Rs.)"], w: 44, a: "right" },
      { h: ["Line Total", "(Rs.)"], w: 60, a: "right" },
    ],
    rows,
    5
  );
  const taxable = d.items.reduce((s2, i) => s2 + i.quantity * i.unitPrice, 0);
  const g = gstTotals(
    d.items.map((i) => ({ taxable: i.quantity * i.unitPrice, gstRate: i.gstRate })),
    d.placeOfSupply
  );
  const gstTotal = g.cgst + g.sgst + g.igst;
  const total = taxable + gstTotal + (d.freightAmount || 0) + (d.roundOff || 0);
  const t = pdf.totals(
    [
      { label: "Total Taxable Value (Rs.)", value: money(taxable) },
      { label: "Total CGST (Rs.)", value: money(g.cgst) },
      { label: "Total SGST / UTGST (Rs.)", value: money(g.sgst) },
      { label: "Total IGST (Rs.)", value: money(g.igst) },
      { label: "Freight / Packing / Other (incl. GST) (Rs.)", value: money(d.freightAmount) },
      { label: "Round Off (Rs.)", value: money(d.roundOff) },
      { label: "TOTAL PO VALUE (Rs.)", value: money(total), strong: true },
    ],
    330
  );
  pdf.sideBox(t.top, t.bottom, 322, [
    { label: "Amount in Words:", text: amountInWords(total) },
    { label: "Total GST in Words:", text: amountInWords(gstTotal) },
    { text: " " },
    { text: "GST note: Intra-state supply (supplier in Telangana, code 36): CGST + SGST. Inter-state supply: IGST. Tax shown must match the rate and HSN on the supplier's tax invoice.", size: 6.8 },
  ]);
  pdf.y = t.bottom + 6;
  const terms = (v(d.terms) || p.poTerms).replace(/Buyer's GSTIN(?! \w)/, `Buyer's GSTIN ${p.gstin || ""}`.trim());
  pdf.box(
    "QUALITY, GST & COMMERCIAL TERMS",
    terms
      .split(/\r?\n/)
      .filter((x) => x.trim())
      .map((x) => ({ text: x.trim(), size: 7 })),
    { headingBar: GREEN }
  );
  pdf.signatures(["PREPARED BY", "SUPPLIER ACCEPTANCE", "Authorised Signatory"]);
  return pdf.output();
}

// ---------------------------------------------------------------------------------------------
// Export Invoice & Packing List
// ---------------------------------------------------------------------------------------------
export interface ExportDocData {
  invoiceNumber: string;
  invoiceDate: Date;
  buyerOrderRef?: string | null;
  proformaRef?: string | null;
  lutArn?: string | null;
  otherReference?: string | null;
  consigneeName: string;
  consigneeAddress?: string | null;
  consigneeCountry?: string | null;
  consigneeContact?: string | null;
  consigneeTaxId?: string | null;
  buyerSame: boolean;
  buyerName?: string | null;
  buyerAddress?: string | null;
  buyerCountry?: string | null;
  buyerContact?: string | null;
  manufacturerName?: string | null;
  manufacturerAddress?: string | null;
  countryOfOrigin: string;
  finalDestination?: string | null;
  placeOfReceipt?: string | null;
  portOfLoading?: string | null;
  portOfDischarge?: string | null;
  incoterms?: string | null;
  paymentTerms?: string | null;
  modeOfShipment?: string | null;
  vesselFlightNo?: string | null;
  containerNo?: string | null;
  marksAndNumbers?: string | null;
  packagesDescription?: string | null;
  currency: string;
  freight: number;
  insurance: number;
  totalPackages: number;
  totalNetWeight: number;
  totalTareWeight: number;
  totalGrossWeight: number;
  packingListNumber?: string | null;
  packingListDate?: Date | null;
  packageDimensions?: string | null;
  totalVolume?: string | null;
  storageCondition?: string | null;
  declaration?: string | null;
  items: {
    description: string;
    hsCode?: string | null;
    batchNumber?: string | null;
    mfgDate?: Date | null;
    expDate?: Date | null;
    packing?: string | null;
    packages?: string | null;
    netWeight: number;
    tareWeight: number;
    grossWeight: number;
    rate: number;
  }[];
}

function exporterAndParties(pdf: DocPdf, d: ExportDocData, p: InvoiceProfile, right: Line[], buyerHeading: string) {
  const exporter: Line[] = [
    { text: p.companyName, bold: true, size: 9 },
    { text: p.address, size: 7.9 },
    { label: "GSTIN:", text: v(p.gstin) },
    { label: "IEC:", text: `${v(p.iec) || "_".repeat(10)}    PAN: ${v(p.pan) || "_".repeat(10)}` },
  ];
  pdf.twoBoxes({ heading: "EXPORTER", lines: exporter }, { lines: right });
  const consignee: Line[] = [
    { text: d.consigneeName, bold: true, size: 8.4 },
    { text: v(d.consigneeAddress) || " " },
    { text: v(d.consigneeCountry) || " " },
    { label: "Tel / Email:", text: v(d.consigneeContact) },
  ];
  if (buyerHeading.startsWith("BUYER") && d.consigneeTaxId !== undefined) consignee.push({ label: "Import Licence / Tax ID:", text: v(d.consigneeTaxId) });
  const buyer: Line[] = d.buyerSame
    ? [{ text: "Same as Consignee", bold: true, size: 8.4 }]
    : [
        { text: v(d.buyerName), bold: true, size: 8.4 },
        { text: v(d.buyerAddress) || " " },
        { text: v(d.buyerCountry) || " " },
        { label: "Tel / Email:", text: v(d.buyerContact) },
      ];
  pdf.twoBoxes({ heading: "CONSIGNEE (SHIP TO)", lines: consignee }, { heading: buyerHeading, lines: buyer });
  pdf.twoBoxes(
    { heading: "MANUFACTURER DETAILS", lines: [{ text: v(d.manufacturerName) || " ", bold: true }, { text: v(d.manufacturerAddress) || " " }] },
    {
      heading: "COUNTRY OF ORIGIN OF GOODS",
      lines: [
        { text: d.countryOfOrigin || "India" },
        { text: " " },
        { text: "COUNTRY OF FINAL DESTINATION", bold: true, size: 7.3 },
        { text: v(d.finalDestination) || " " },
      ],
    }
  );
}

export function renderExportInvoice(d: ExportDocData, p: InvoiceProfile): ArrayBuffer {
  const pdf = new DocPdf(p, p.email);
  pdf.header("EXPORT INVOICE", "(Commercial Invoice – Supply meant for export under LUT / Bond without payment of IGST)");
  exporterAndParties(
    pdf,
    d,
    p,
    [
      { label: "Invoice No.:", text: d.invoiceNumber },
      { label: "Invoice Date:", text: dmy(d.invoiceDate) },
      { label: "Buyer's Order / PO No. & Date:", text: v(d.buyerOrderRef) },
      { label: "Proforma Invoice No. & Date:", text: v(d.proformaRef) },
      { label: "LUT ARN & Date:", text: v(d.lutArn) || v(p.lutArn) },
      { label: "Other Reference(s):", text: v(d.otherReference) },
      { label: "Drug / Export Licence (if applicable):", text: v(p.drugLicence) },
    ],
    "BUYER (BILL TO) – if other than consignee"
  );
  pdf.strip([
    { heading: "Place of Receipt by Pre-Carrier", value: v(d.placeOfReceipt) },
    { heading: "Port of Loading", value: v(d.portOfLoading) },
    { heading: "Port of Discharge", value: v(d.portOfDischarge) },
  ]);
  pdf.strip([
    { heading: "Incoterms (2020)", value: v(d.incoterms) },
    { heading: "Payment Terms", value: v(d.paymentTerms) },
    { heading: "Mode of Shipment", value: v(d.modeOfShipment) },
    { heading: "Vessel / Flight / AWB / BL No.", value: v(d.vesselFlightNo) },
  ]);
  pdf.strip([
    { heading: "MARKS & NOS. / CONTAINER NO.", value: [v(d.marksAndNumbers), v(d.containerNo)].filter(Boolean).join(" / ") },
    { heading: "NO. & KIND OF PACKAGES", value: v(d.packagesDescription) },
  ]);
  const rows = d.items.map((it, i) => {
    const amt = it.netWeight * it.rate;
    const desc = [v(it.description), it.batchNumber ? `Batch No.: ${it.batchNumber}` : "", it.mfgDate || it.expDate ? `Mfg: ${my(it.mfgDate)}  Exp: ${my(it.expDate)}` : ""].filter(Boolean).join("\n");
    return [String(i + 1), desc, v(it.hsCode), v(it.packing), qty(it.netWeight), d.currency, money(it.rate), money(amt)];
  });
  pdf.table(
    [
      { h: ["Sl"], w: 20, a: "center" },
      { h: ["Description of Goods"], w: 170 },
      { h: ["HS Code", "(8-digit)"], w: 52, a: "center" },
      { h: ["Packing"], w: 58, a: "center" },
      { h: ["Net Weight", "(KG)"], w: 54, a: "right" },
      { h: ["Currency"], w: 40, a: "center" },
      { h: ["Rate / KG"], w: 54, a: "right" },
      { h: ["Total Amount", "(Currency)"], w: 74, a: "right" },
    ],
    rows,
    1
  );
  const fob = d.items.reduce((s, i) => s + i.netWeight * i.rate, 0);
  const total = fob + (d.freight || 0) + (d.insurance || 0);
  pdf.totals(
    [
      { label: `TOTAL FOB VALUE (${d.currency})`, value: money(fob) },
      { label: `Freight (${d.currency})`, value: money(d.freight) },
      { label: `Insurance (${d.currency})`, value: money(d.insurance) },
      { label: `TOTAL INVOICE VALUE (${d.currency})`, value: money(total), strong: true },
    ],
    300
  );
  pdf.box("", [
    { label: "Amount in Words:", text: currencyWords(total, d.currency) },
    {
      text: `Total Net Weight: ${qty(d.totalNetWeight)} KG     Total Gross Weight: ${qty(d.totalGrossWeight)} KG     Total Tare Weight: ${qty(d.totalTareWeight)} KG     Total Packages: ${d.totalPackages || ""}`,
      size: 7.6,
    },
  ]);
  pdf.twoBoxes(
    {
      heading: "BANK DETAILS FOR REMITTANCE",
      lines: [
        { label: "Beneficiary:", text: p.bankAccountName || p.companyName },
        { label: "Bank & Branch:", text: v(p.bankName) },
        { label: `A/C No. (${p.bankAccountType || "Current"}):`, text: v(p.bankAccountNo) },
        { label: "SWIFT Code:", text: `${v(p.bankSwift) || "_".repeat(10)}    IFSC: ${v(p.bankIfsc) || "_".repeat(10)}` },
        { label: "AD Code:", text: v(p.bankAdCode) },
      ],
    },
    {
      heading: "DECLARATION",
      lines: p.exportDeclaration
        .split(/\r?\n/)
        .filter((x) => x.trim())
        .map((x) => ({ text: x.trim(), size: 7 })),
    }
  );
  pdf.box(
    "CLAIMS & COMPLAINTS",
    p.exportClaims
      .split(/\r?\n/)
      .filter((x) => x.trim())
      .map((x) => {
        const [k, ...rest] = x.split(":");
        return rest.length ? { label: `${k.trim()}:`, text: rest.join(":").trim(), size: 7 } : { text: x.trim(), size: 7 };
      })
  );
  pdf.signatures(["BUYER'S ACCEPTANCE / SEAL", "Authorised Signatory"], "Signature & Date:");
  return pdf.output();
}

export function renderPackingList(d: ExportDocData, p: InvoiceProfile): ArrayBuffer {
  const pdf = new DocPdf(p, p.email);
  pdf.header("PACKING LIST", "(Packing Details – to be read with Export Invoice)");
  exporterAndParties(
    pdf,
    d,
    p,
    [
      { label: "Packing List No.:", text: v(d.packingListNumber) },
      { label: "Packing List Date:", text: dmy(d.packingListDate || d.invoiceDate) },
      { label: "Export Invoice No. & Date:", text: `${d.invoiceNumber} / ${dmy(d.invoiceDate)}` },
      { label: "Buyer's Order / PO No. & Date:", text: v(d.buyerOrderRef) },
      { label: "Other Reference(s):", text: v(d.otherReference) },
    ],
    "NOTIFY PARTY / BUYER (BILL TO) – if other than consignee"
  );
  pdf.strip([
    { heading: "Place of Receipt by Pre-Carrier", value: v(d.placeOfReceipt) },
    { heading: "Port of Loading", value: v(d.portOfLoading) },
    { heading: "Port of Discharge", value: v(d.portOfDischarge) },
  ]);
  pdf.strip([
    { heading: "Mode of Shipment", value: v(d.modeOfShipment) },
    { heading: "Vessel / Flight / AWB / BL No.", value: v(d.vesselFlightNo) },
    { heading: "Container No. / Seal No.", value: v(d.containerNo) },
    { heading: "Marks & Nos.", value: v(d.marksAndNumbers) },
  ]);
  const rows = d.items.map((it, i) => [
    String(i + 1),
    v(it.description),
    v(it.batchNumber),
    [my(it.mfgDate), my(it.expDate)].filter(Boolean).join(" – "),
    v(it.packages) || v(it.packing),
    money(it.netWeight),
    money(it.tareWeight),
    money(it.grossWeight),
  ]);
  pdf.table(
    [
      { h: ["Sl"], w: 20, a: "center" },
      { h: ["Description of Goods"], w: 150 },
      { h: ["Batch No."], w: 58, a: "center" },
      { h: ["Mfg. / Exp.", "Date"], w: 66, a: "center" },
      { h: ["No. & Kind of", "Packages"], w: 82, a: "center" },
      { h: ["Net Weight", "(KG)"], w: 56, a: "right" },
      { h: ["Tare", "Weight", "(KG)"], w: 48, a: "right" },
      { h: ["Gross Weight", "(KG)"], w: 60, a: "right" },
    ],
    [...rows, ["", "", "", "", "TOTAL", money(d.totalNetWeight), money(d.totalTareWeight), money(d.totalGrossWeight)]],
    3
  );
  pdf.box("", [
    { label: "Total Packages in Words:", text: `${amountInWords(d.totalPackages || 0).replace(/^Rupees /, "").replace(/ Only$/, "")} Only (${d.totalPackages || 0} packages)` },
    { text: `Total Net Weight: ${qty(d.totalNetWeight)} KG     Total Tare Weight: ${qty(d.totalTareWeight)} KG     Total Gross Weight: ${qty(d.totalGrossWeight)} KG`, size: 7.6 },
    { text: `Package Dimensions (L x W x H): ${v(d.packageDimensions) || "____"}     Total Volume: ${v(d.totalVolume) || "____"}     Storage Condition: ${v(d.storageCondition) || "____"}`, size: 7.6 },
  ]);
  pdf.box(
    "DECLARATION",
    (v(d.declaration) || p.packingDeclaration)
      .split(/\r?\n/)
      .filter((x) => x.trim())
      .map((x) => ({ text: x.trim(), size: 7 }))
  );
  pdf.signatures(["RECEIVED BY / BUYER'S SEAL", "Authorised Signatory"], "Signature & Date:");
  return pdf.output();
}

// ---------------------------------------------------------------------------------------------
// Sales Return Note (Domestic)
// ---------------------------------------------------------------------------------------------
import { RETURN_REASONS, QC_DISPOSITIONS, RESOLUTIONS } from "./doc-constants";
export { RETURN_REASONS, QC_DISPOSITIONS, RESOLUTIONS };

export interface ReturnDocData {
  returnNumber: string;
  returnDate: Date;
  originalInvoiceRef?: string | null;
  customerName: string;
  customerAddress?: string | null;
  customerState?: string | null;
  placeOfSupply: string;
  customerGstin?: string | null;
  customerDrugLicence?: string | null;
  customerContact?: string | null;
  customerPoRef?: string | null;
  authorisationRef?: string | null;
  transportRef?: string | null;
  ewayBillNumber?: string | null;
  dateReceived?: Date | null;
  verifiedBy?: string | null;
  packagesCondition?: string | null;
  returnType: string;
  reasons: string[];
  reasonDetails?: string | null;
  qcDisposition?: string | null;
  qcRemarks?: string | null;
  resolution?: string | null;
  creditNoteRef?: string | null;
  remarks?: string | null;
  roundOff: number;
  items: { description: string; hsnCode?: string | null; batchNumber?: string | null; quantity: number; unit: string; rate: number; gstRate: number; condition?: string | null }[];
}

const tick = (on: boolean) => (on ? "[X]" : "[  ]");

export function renderSalesReturn(d: ReturnDocData, p: InvoiceProfile): ArrayBuffer {
  const pdf = new DocPdf(p, p.email);
  pdf.header("SALES RETURN NOTE – DOMESTIC", "(Domestic Sales Return against Tax Invoice – GST Credit Note Reference)");
  pdf.twoBoxes(
    {
      heading: "CUSTOMER (RETURNED BY)",
      lines: [
        { text: d.customerName, bold: true, size: 8.4 },
        { text: v(d.customerAddress) || " " },
        { label: "State & Code:", text: `${v(d.customerState) || stateLabel(d.placeOfSupply)}    Place of Supply: ${stateLabel(d.placeOfSupply)}` },
        { label: "GSTIN:", text: v(d.customerGstin) + (d.customerDrugLicence ? `   Drug Licence No.: ${d.customerDrugLicence}` : "") },
        { label: "Contact / Tel / Email:", text: v(d.customerContact) },
      ],
    },
    {
      lines: [
        { label: "Sales Return No.:", text: d.returnNumber },
        { label: "Sales Return Date:", text: dmy(d.returnDate) },
        { label: "Original Tax Invoice No. & Date:", text: v(d.originalInvoiceRef) },
        { label: "Customer PO No. & Date:", text: v(d.customerPoRef) },
        { label: "Return Authorisation / Approval Ref.:", text: v(d.authorisationRef) },
        { label: "Transporter / LR No. / Vehicle No.:", text: v(d.transportRef) },
        { label: "E-Way Bill No. (if applicable):", text: v(d.ewayBillNumber) },
      ],
    }
  );
  pdf.twoBoxes(
    {
      heading: "RETURNED TO (RECEIVING LOCATION)",
      lines: [{ text: p.companyName, bold: true, size: 8.4 }, { text: p.address }, { label: "GSTIN:", text: v(p.gstin) }],
    },
    {
      heading: "RETURN RECEIPT DETAILS",
      lines: [
        { label: "Date Received:", text: dmy(d.dateReceived) },
        { label: "Received Qty Verified By:", text: v(d.verifiedBy) },
        { label: "No. & Condition of Packages:", text: v(d.packagesCondition) },
        { label: "Return Type:", text: `${tick(d.returnType === "FULL")} Full   ${tick(d.returnType !== "FULL")} Partial` },
      ],
    }
  );
  pdf.box("REASON FOR RETURN (TICK ONE OR MORE)", [
    { text: RETURN_REASONS.slice(0, 4).map((r) => `${tick(d.reasons.includes(r.key))} ${r.label}`).join("     "), size: 7.6 },
    { text: RETURN_REASONS.slice(4).map((r) => `${tick(d.reasons.includes(r.key))} ${r.label}`).join("     "), size: 7.6 },
    { label: "Details:", text: v(d.reasonDetails) },
  ]);
  const rows = d.items.map((it, i) => {
    const taxable = it.quantity * it.rate;
    return [String(i + 1), v(it.description), v(it.hsnCode), v(it.batchNumber), qty(it.quantity), it.unit, money(it.rate), money(taxable), `${it.gstRate}%`, money((taxable * it.gstRate) / 100), v(it.condition)];
  });
  pdf.table(
    [
      { h: ["Sl"], w: 18, a: "center" },
      { h: ["Description of Goods"], w: 118 },
      { h: ["HSN", "Code"], w: 40, a: "center" },
      { h: ["Batch", "No."], w: 44, a: "center" },
      { h: ["Returned", "Qty"], w: 42, a: "right" },
      { h: ["UoM"], w: 26, a: "center" },
      { h: ["Rate (Rs.)"], w: 44, a: "right" },
      { h: ["Taxable", "Value (Rs.)"], w: 52, a: "right" },
      { h: ["GST", "Rate %"], w: 34, a: "center" },
      { h: ["GST", "Amount (Rs.)"], w: 48, a: "right" },
      { h: ["Condition", "on Receipt"], w: 52, a: "center" },
    ],
    rows,
    3
  );
  const taxable = d.items.reduce((s, i) => s + i.quantity * i.rate, 0);
  const g = gstTotals(
    d.items.map((i) => ({ taxable: i.quantity * i.rate, gstRate: i.gstRate })),
    d.placeOfSupply
  );
  const total = taxable + g.cgst + g.sgst + g.igst + (d.roundOff || 0);
  pdf.totals(
    [
      { label: "TOTAL TAXABLE VALUE OF RETURNED GOODS (Rs.)", value: money(taxable) },
      { label: "CGST (Rs.)", value: money(g.cgst) },
      { label: "SGST / UTGST (Rs.)", value: money(g.sgst) },
      { label: "IGST (Rs.)", value: money(g.igst) },
      { label: "Round Off (Rs.)", value: money(d.roundOff) },
      { label: "TOTAL CREDIT NOTE AMOUNT (Rs.)", value: money(total), strong: true },
    ],
    L
  );
  pdf.box("", [{ label: "Amount in Words:", text: amountInWords(total) }]);
  pdf.twoBoxes(
    {
      heading: "INSPECTION / QC DISPOSITION",
      lines: [
        { text: QC_DISPOSITIONS.slice(0, 2).map((q) => `${tick(d.qcDisposition === q.key)} ${q.label}`).join("     "), size: 7.6 },
        { text: QC_DISPOSITIONS.slice(2).map((q) => `${tick(d.qcDisposition === q.key)} ${q.label}`).join("     "), size: 7.6 },
        { label: "QC Remarks / Report Ref.:", text: v(d.qcRemarks) },
      ],
    },
    {
      heading: "RESOLUTION TO CUSTOMER",
      lines: [
        { text: RESOLUTIONS.slice(0, 2).map((q) => `${tick(d.resolution === q.key)} ${q.label}`).join("     "), size: 7.6 },
        { text: RESOLUTIONS.slice(2).map((q) => `${tick(d.resolution === q.key)} ${q.label}`).join("     "), size: 7.6 },
        { label: "Credit Note No. & Date:", text: v(d.creditNoteRef) },
      ],
    }
  );
  pdf.box("REMARKS & DECLARATION", [{ text: v(d.remarks) || " " }, { text: p.salesReturnDeclaration, size: 7 }]);
  pdf.signatures(["PREPARED BY / STORES", "CUSTOMER ACKNOWLEDGEMENT", "Authorised Signatory"]);
  return pdf.output();
}

export { BLUE, TINT, R };
