import { prisma } from "./db";
import { normaliseLines, docTotals, productNameMap, str, toNum, parseDate } from "./doc-totals";
import type { SalesDocData } from "./doc-renderers";

export const PROFORMA_STATUSES = ["ISSUED", "CONFIRMED", "CANCELLED"] as const;

export const PROFORMA_INCLUDE = {
  items: { orderBy: { id: "asc" }, include: { product: { select: { id: true, name: true, sku: true } } } },
  quotation: { select: { id: true, quotationNumber: true } },
  customer: { select: { id: true, name: true } },
} as const;

export function loadProforma(id: string) {
  return prisma.proformaInvoice.findUnique({ where: { id }, include: PROFORMA_INCLUDE });
}

/** Header + item data for create / edit. */
export async function proformaPayload(body: Record<string, unknown>) {
  const names = await productNameMap(prisma, body.items);
  const lines = normaliseLines(body.items, names);
  const placeOfSupply = str(body.placeOfSupply) || "36-Telangana";
  const freightAmount = toNum(body.freightAmount);
  const t = docTotals(lines, placeOfSupply, freightAmount);
  const consigneeSame = body.consigneeSame !== false;
  const header = {
    proformaDate: parseDate(body.proformaDate) ?? new Date(),
    quotationId: str(body.quotationId),
    customerId: str(body.customerId),
    buyerName: str(body.buyerName) || "",
    buyerAddress: str(body.buyerAddress),
    buyerState: str(body.buyerState),
    buyerGstin: str(body.buyerGstin),
    buyerDrugLicence: str(body.buyerDrugLicence),
    buyerContact: str(body.buyerContact),
    consigneeSame,
    consigneeName: consigneeSame ? null : str(body.consigneeName),
    consigneeAddress: consigneeSame ? null : str(body.consigneeAddress),
    consigneeState: consigneeSame ? null : str(body.consigneeState),
    consigneeGstin: consigneeSame ? null : str(body.consigneeGstin),
    consigneeContact: consigneeSame ? null : str(body.consigneeContact),
    enquiryRef: str(body.enquiryRef),
    validity: str(body.validity),
    placeOfSupply,
    leadTime: str(body.leadTime),
    paymentTerms: str(body.paymentTerms),
    deliveryTerms: str(body.deliveryTerms),
    modeOfTransport: str(body.modeOfTransport),
    freightTerms: str(body.freightTerms),
    freightAmount,
    subtotal: t.taxable,
    cgstAmount: t.cgst,
    sgstAmount: t.sgst,
    igstAmount: t.igst,
    grandTotal: t.grand,
    terms: str(body.terms),
  };
  const items = lines.map((l) => ({
    productId: l.productId,
    description: l.description,
    specification: l.specification,
    casNumber: l.casNumber,
    hsnCode: l.hsnCode,
    packing: l.packing,
    quantity: l.quantity,
    unit: l.unit,
    unitPrice: l.unitPrice,
    gstRate: l.gstRate,
    amount: l.taxableValue,
    gstAmount: l.gstAmount,
  }));
  return { header, items };
}

/** Pre-fills a proforma from an accepted quotation (buyer, terms and lines). */
export async function proformaDraftFromQuotation(quotationId: string) {
  const q = await prisma.quotation.findUnique({ where: { id: quotationId }, include: { customer: true, items: { orderBy: { id: "asc" }, include: { product: { select: { name: true } } } } } });
  if (!q) return null;
  const c = q.customer;
  return {
    quotationId: q.id,
    quotationNumber: q.quotationNumber,
    customerId: c.id,
    buyerName: c.name,
    buyerAddress: [c.address, c.city, c.country && c.country !== "India" ? c.country : null].filter(Boolean).join(", "),
    buyerState: c.state || "",
    buyerGstin: c.gstin || "",
    buyerContact: [c.contactPerson, c.phone, c.email].filter(Boolean).join(" / "),
    enquiryRef: q.enquiryRef || `Our Quotation ${q.quotationNumber}`,
    placeOfSupply: q.placeOfSupply,
    paymentTerms: q.paymentTerms || "",
    deliveryTerms: q.deliveryTerms || "",
    modeOfTransport: q.modeOfTransport || "",
    freightTerms: q.freightTerms || "",
    freightAmount: q.freightAmount,
    items: q.items.map((i) => ({
      productId: i.productId,
      description: i.description || i.product?.name || "",
      specification: i.specification || "",
      casNumber: i.casNumber || "",
      hsnCode: i.hsnCode || "",
      packing: i.packing || "",
      quantity: i.quantity,
      unit: i.unit,
      unitPrice: i.unitPrice,
      gstRate: i.gstRate,
    })),
  };
}

type P = NonNullable<Awaited<ReturnType<typeof loadProforma>>>;
export function proformaDocData(p: P): SalesDocData {
  return {
    kind: "PROFORMA",
    number: p.proformaNumber,
    date: p.proformaDate,
    enquiryRef: p.enquiryRef,
    validity: p.validity,
    placeOfSupply: p.placeOfSupply,
    leadTime: p.leadTime,
    buyerName: p.buyerName,
    buyerAddress: p.buyerAddress,
    buyerState: p.buyerState,
    buyerGstin: p.buyerGstin,
    buyerDrugLicence: p.buyerDrugLicence,
    buyerContact: p.buyerContact,
    consigneeSame: p.consigneeSame,
    consigneeName: p.consigneeName,
    consigneeAddress: p.consigneeAddress,
    consigneeState: p.consigneeState,
    consigneeGstin: p.consigneeGstin,
    consigneeContact: p.consigneeContact,
    paymentTerms: p.paymentTerms,
    deliveryTerms: p.deliveryTerms,
    modeOfTransport: p.modeOfTransport,
    freightTerms: p.freightTerms,
    freightAmount: p.freightAmount,
    terms: p.terms,
    items: p.items.map((i) => ({
      description: i.description,
      specification: i.specification,
      casNumber: i.casNumber,
      hsnCode: i.hsnCode,
      packing: i.packing,
      quantity: i.quantity,
      unit: i.unit,
      unitPrice: i.unitPrice,
      gstRate: i.gstRate,
    })),
  };
}
