import { prisma } from "./db";
import { normaliseLines, docTotals, productNameMap, parseDate, str, toNum } from "./doc-totals";
import type { SalesDocData } from "./doc-renderers";
import { dmy } from "./doc-pdf";

export const QUOTATION_STATUSES = ["DRAFT", "SENT", "ACCEPTED", "REJECTED", "EXPIRED", "INVOICED"] as const;

export const QUOTATION_INCLUDE = {
  customer: { select: { id: true, name: true, phone: true, email: true, gstin: true, address: true, city: true, state: true, country: true, contactPerson: true, isBlocked: true, blockReason: true } },
  createdBy: { select: { id: true, name: true, email: true } },
  items: { orderBy: { id: "asc" }, include: { product: { select: { id: true, name: true, sku: true, unitOfMeasurement: true, grade: true, casNumber: true } } } },
  invoices: { select: { id: true, invoiceNumber: true, status: true, grandTotal: true } },
  proformas: { select: { id: true, proformaNumber: true, status: true, grandTotal: true } },
} as const;

/** Builds the Prisma data for a quotation (create or full edit) from the posted body. */
export async function quotationPayload(body: Record<string, unknown>) {
  const names = await productNameMap(prisma, body.items);
  const lines = normaliseLines(body.items, names);
  const placeOfSupply = str(body.placeOfSupply) || "36-Telangana";
  const freightAmount = toNum(body.freightAmount);
  const t = docTotals(lines, placeOfSupply, freightAmount);
  const header = {
    validUntilDate: parseDate(body.validUntilDate),
    enquiryRef: str(body.enquiryRef),
    placeOfSupply,
    paymentTerms: str(body.paymentTerms),
    deliveryTerms: str(body.deliveryTerms),
    modeOfTransport: str(body.modeOfTransport),
    freightTerms: str(body.freightTerms),
    freightAmount,
    remarks: str(body.remarks),
    notes: str(body.notes),
    terms: str(body.terms),
    subtotal: t.taxable,
    taxRate: lines.length ? Math.max(...lines.map((l) => l.gstRate)) : 18,
    taxAmount: t.gst,
    cgstAmount: t.cgst,
    sgstAmount: t.sgst,
    igstAmount: t.igst,
    grandTotal: t.grand,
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
    taxableValue: l.taxableValue,
    gstAmount: l.gstAmount,
    lineTotal: l.taxableValue + l.gstAmount,
  }));
  return { header, items };
}

type Q = NonNullable<Awaited<ReturnType<typeof loadQuotation>>>;
export function loadQuotation(id: string) {
  return prisma.quotation.findUnique({ where: { id }, include: QUOTATION_INCLUDE });
}

export function quotationDocData(q: Q): SalesDocData {
  const c = q.customer;
  return {
    kind: "QUOTATION",
    number: q.quotationNumber,
    date: q.quotationDate,
    enquiryRef: q.enquiryRef,
    validity: q.validUntilDate ? dmy(q.validUntilDate) : null,
    placeOfSupply: q.placeOfSupply,
    buyerName: c.name,
    buyerAddress: [c.address, c.city, c.country && c.country !== "India" ? c.country : null].filter(Boolean).join(", "),
    buyerState: c.state,
    buyerGstin: c.gstin,
    buyerContact: [c.contactPerson, c.phone, c.email].filter(Boolean).join(" / "),
    consigneeSame: true,
    paymentTerms: q.paymentTerms,
    deliveryTerms: q.deliveryTerms,
    modeOfTransport: q.modeOfTransport,
    freightTerms: q.freightTerms,
    freightAmount: q.freightAmount,
    remarks: q.remarks,
    terms: q.terms,
    items: q.items.map((i) => ({
      description: i.description || i.product?.name || "",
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
