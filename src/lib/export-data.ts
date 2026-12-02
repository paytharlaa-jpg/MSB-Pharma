import { prisma } from "./db";
import { str, toNum, parseDate } from "./doc-totals";
import type { ExportDocData, ReturnDocData } from "./doc-renderers";

const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

// ---------------------------------------------------------------------------------------------
// Export invoice + packing list (one record, two documents)
// ---------------------------------------------------------------------------------------------
export const EXPORT_INCLUDE = { items: { orderBy: { id: "asc" }, include: { product: { select: { id: true, name: true } } } } } as const;
export const loadExport = (id: string) => prisma.exportInvoice.findUnique({ where: { id }, include: EXPORT_INCLUDE });

const EXPORT_TEXT = [
  "buyerOrderRef", "proformaRef", "lutArn", "otherReference", "consigneeAddress", "consigneeCountry", "consigneeContact", "consigneeTaxId",
  "buyerName", "buyerAddress", "buyerCountry", "buyerContact", "manufacturerName", "manufacturerAddress", "finalDestination", "placeOfReceipt",
  "portOfLoading", "portOfDischarge", "incoterms", "paymentTerms", "modeOfShipment", "vesselFlightNo", "containerNo", "marksAndNumbers",
  "packagesDescription", "packageDimensions", "totalVolume", "storageCondition", "declaration",
] as const;

export function exportPayload(body: Record<string, unknown>) {
  const items = (Array.isArray(body.items) ? (body.items as Record<string, unknown>[]) : [])
    .filter((i) => str(i.description) && toNum(i.netWeight) > 0)
    .map((i) => {
      const netWeight = r3(toNum(i.netWeight));
      const tareWeight = r3(toNum(i.tareWeight));
      const rate = toNum(i.rate);
      return {
        productId: str(i.productId),
        description: str(i.description)!,
        hsCode: str(i.hsCode),
        batchNumber: str(i.batchNumber),
        mfgDate: parseDate(i.mfgDate),
        expDate: parseDate(i.expDate),
        packing: str(i.packing),
        packages: str(i.packages),
        packageCount: Math.max(Math.round(toNum(i.packageCount)), 0),
        netWeight,
        tareWeight,
        grossWeight: r3(toNum(i.grossWeight) || netWeight + tareWeight),
        rate,
        amount: r2(netWeight * rate),
      };
    });
  const text = Object.fromEntries(EXPORT_TEXT.map((k) => [k, str(body[k])])) as Record<(typeof EXPORT_TEXT)[number], string | null>;
  const fob = r2(items.reduce((a, i) => a + i.amount, 0));
  const freight = toNum(body.freight);
  const insurance = toNum(body.insurance);
  const buyerSame = body.buyerSame !== false;
  const header = {
    ...text,
    ...(buyerSame ? { buyerName: null, buyerAddress: null, buyerCountry: null, buyerContact: null } : {}),
    invoiceDate: parseDate(body.invoiceDate) ?? new Date(),
    packingListDate: parseDate(body.packingListDate) ?? parseDate(body.invoiceDate) ?? new Date(),
    consigneeName: str(body.consigneeName) || "",
    buyerSame,
    countryOfOrigin: str(body.countryOfOrigin) || "India",
    currency: str(body.currency) || "USD",
    fobValue: fob,
    freight,
    insurance,
    totalValue: r2(fob + freight + insurance),
    totalPackages: items.reduce((a, i) => a + i.packageCount, 0),
    totalNetWeight: r3(items.reduce((a, i) => a + i.netWeight, 0)),
    totalTareWeight: r3(items.reduce((a, i) => a + i.tareWeight, 0)),
    totalGrossWeight: r3(items.reduce((a, i) => a + i.grossWeight, 0)),
    status: ["ISSUED", "SHIPPED", "CANCELLED"].includes(String(body.status)) ? String(body.status) : "ISSUED",
  };
  return { header, items };
}

type EX = NonNullable<Awaited<ReturnType<typeof loadExport>>>;
export function exportDocData(e: EX): ExportDocData {
  return {
    ...e,
    items: e.items.map((i) => ({ ...i })),
  };
}

// ---------------------------------------------------------------------------------------------
// Sales return
// ---------------------------------------------------------------------------------------------
export const RETURN_INCLUDE = {
  items: { orderBy: { id: "asc" }, include: { product: { select: { id: true, name: true } } } },
  invoice: { select: { id: true, invoiceNumber: true, invoiceDate: true } },
} as const;
export const loadReturn = (id: string) => prisma.salesReturn.findUnique({ where: { id }, include: RETURN_INCLUDE });

const RETURN_TEXT = [
  "originalInvoiceRef", "customerAddress", "customerState", "customerGstin", "customerDrugLicence", "customerContact", "customerPoRef",
  "authorisationRef", "transportRef", "ewayBillNumber", "verifiedBy", "packagesCondition", "reasonDetails", "qcDisposition", "qcRemarks",
  "resolution", "creditNoteRef", "remarks",
] as const;

export function returnPayload(body: Record<string, unknown>) {
  const items = (Array.isArray(body.items) ? (body.items as Record<string, unknown>[]) : [])
    .filter((i) => str(i.description) && toNum(i.quantity) > 0)
    .map((i) => {
      const quantity = r3(toNum(i.quantity));
      const rate = toNum(i.rate);
      const gstRate = toNum(i.gstRate, 18);
      const taxableValue = r2(quantity * rate);
      return {
        productId: str(i.productId),
        description: str(i.description)!,
        hsnCode: str(i.hsnCode),
        batchNumber: str(i.batchNumber),
        quantity,
        unit: str(i.unit) || "KG",
        rate,
        taxableValue,
        gstRate,
        gstAmount: r2((taxableValue * gstRate) / 100),
        condition: str(i.condition),
      };
    });
  const placeOfSupply = str(body.placeOfSupply) || "36-Telangana";
  const intra = placeOfSupply.slice(0, 2) === "36";
  const taxable = r2(items.reduce((a, i) => a + i.taxableValue, 0));
  const gst = r2(items.reduce((a, i) => a + i.gstAmount, 0));
  const roundOff = toNum(body.roundOff);
  const text = Object.fromEntries(RETURN_TEXT.map((k) => [k, str(body[k])])) as Record<(typeof RETURN_TEXT)[number], string | null>;
  const header = {
    ...text,
    returnDate: parseDate(body.returnDate) ?? new Date(),
    dateReceived: parseDate(body.dateReceived),
    invoiceId: str(body.invoiceId),
    customerName: str(body.customerName) || "",
    placeOfSupply,
    returnType: body.returnType === "FULL" ? "FULL" : "PARTIAL",
    reasons: JSON.stringify(Array.isArray(body.reasons) ? body.reasons.filter((x) => typeof x === "string") : []),
    taxableAmount: taxable,
    cgstAmount: intra ? r2(gst / 2) : 0,
    sgstAmount: intra ? r2(gst - r2(gst / 2)) : 0,
    igstAmount: intra ? 0 : gst,
    roundOff,
    totalAmount: r2(taxable + gst + roundOff),
  };
  return { header, items };
}

type SR = NonNullable<Awaited<ReturnType<typeof loadReturn>>>;
export function returnDocData(r: SR): ReturnDocData {
  let reasons: string[] = [];
  try {
    reasons = JSON.parse(r.reasons);
  } catch {
    reasons = [];
  }
  return {
    ...r,
    originalInvoiceRef: r.originalInvoiceRef || (r.invoice ? `${r.invoice.invoiceNumber} / ${r.invoice.invoiceDate.toLocaleDateString("en-GB").replace(/\//g, "-")}` : null),
    reasons,
    items: r.items.map((i) => ({ ...i })),
  };
}
