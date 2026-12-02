import { prisma } from "./db";
import { normaliseLines, docTotals, productNameMap, str, toNum, parseDate } from "./doc-totals";
import type { PoDocData } from "./doc-renderers";

export const PO_STATUSES = ["DRAFT", "ISSUED", "PARTIALLY_RECEIVED", "COMPLETED", "CANCELLED"] as const;

export const PO_INCLUDE = {
  supplier: true,
  createdBy: { select: { id: true, name: true, email: true } },
  items: { orderBy: { id: "asc" }, include: { product: { select: { id: true, name: true, sku: true, unitOfMeasurement: true } } } },
  payments: { orderBy: { paymentDate: "asc" as const } },
  goodsReceiptNotes: {
    select: {
      id: true,
      grnNumber: true,
      receiptDate: true,
      qcStatus: true,
      remarks: true,
      invoiceNumberDate: true,
      items: { orderBy: { id: "asc" }, select: { productId: true, materialDescription: true, receivedQuantity: true, acceptedQuantity: true, rejectedQuantity: true, remarks: true } },
    },
    orderBy: { receiptDate: "asc" as const },
  },
} as const;

export function loadPurchaseOrder(id: string) {
  return prisma.purchaseOrder.findUnique({ where: { id }, include: PO_INCLUDE });
}
type PO = NonNullable<Awaited<ReturnType<typeof loadPurchaseOrder>>>;

const r2 = (n: number) => Math.round(n * 100) / 100;

export async function poPayload(body: Record<string, unknown>) {
  const names = await productNameMap(prisma, body.items);
  const lines = normaliseLines(body.items, names);
  const placeOfSupply = str(body.placeOfSupply) || "36-Telangana";
  const freightAmount = toNum(body.freightAmount);
  const roundOff = toNum(body.roundOff);
  const t = docTotals(lines, placeOfSupply, freightAmount, roundOff);
  const header = {
    orderDate: parseDate(body.orderDate) ?? new Date(),
    supplierQuotationRef: str(body.supplierQuotationRef),
    quotationValidTill: parseDate(body.quotationValidTill),
    requiredDeliveryDate: parseDate(body.requiredDeliveryDate),
    expectedDeliveryDate: parseDate(body.requiredDeliveryDate),
    customerOrderRef: str(body.customerOrderRef),
    placeOfSupply,
    reverseCharge: str(body.reverseCharge) || "No",
    deliverToAddress: str(body.deliverToAddress),
    deliveryState: str(body.deliveryState),
    deliveryContact: str(body.deliveryContact),
    paymentTerms: str(body.paymentTerms),
    deliveryTerms: str(body.deliveryTerms),
    modeOfTransport: str(body.modeOfTransport),
    freightTerms: str(body.freightTerms),
    freightAmount,
    roundOff,
    terms: str(body.terms),
    notes: str(body.notes),
    paymentDueDate: parseDate(body.paymentDueDate),
    taxableAmount: t.taxable,
    cgstAmount: t.cgst,
    sgstAmount: t.sgst,
    igstAmount: t.igst,
    totalAmount: t.grand,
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
    lineTotal: r2(l.taxableValue + l.gstAmount),
  }));
  return { header, items };
}

export function paymentStatusFor(total: number, paid: number) {
  if (paid <= 0.009) return "UNPAID";
  if (paid + 0.009 >= total) return "PAID";
  return "PARTIALLY_PAID";
}

/** Recomputes paid / status from payment rows (call inside the same transaction). */
export async function refreshPoPayments(tx: Pick<typeof prisma, "purchaseOrder" | "purchasePayment">, poId: string) {
  const po = await tx.purchaseOrder.findUnique({ where: { id: poId }, select: { totalAmount: true } });
  if (!po) return;
  const agg = await tx.purchasePayment.aggregate({ where: { purchaseOrderId: poId }, _sum: { amount: true } });
  const paid = r2(agg._sum.amount || 0);
  await tx.purchaseOrder.update({ where: { id: poId }, data: { paidAmount: paid, paymentStatus: paymentStatusFor(po.totalAmount, paid) } });
}

const norm = (s: string | null | undefined) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * PO vs GRN match: for every PO line, the quantity accepted on linked GRNs (matched by product,
 * otherwise by description), its value at the PO rate, the balance, and the GRN remarks.
 */
export function poGrnMatch(po: Pick<PO, "items" | "goodsReceiptNotes" | "status">) {
  const grnLines = po.goodsReceiptNotes.flatMap((g) => g.items.map((i) => ({ ...i, grnNumber: g.grnNumber, grnRemarks: g.remarks })));
  const lines = po.items.map((it) => {
    const matched = grnLines.filter((g) => (it.productId && g.productId ? g.productId === it.productId : norm(g.materialDescription) === norm(it.description)));
    const received = r2(matched.reduce((a, g) => a + (g.acceptedQuantity || 0), 0));
    const rejected = r2(matched.reduce((a, g) => a + (g.rejectedQuantity || 0), 0));
    const balance = r2(Math.max(it.quantity - received, 0));
    const remarks = Array.from(new Set(matched.flatMap((g) => [g.remarks, g.grnRemarks]).filter(Boolean))).join("; ");
    return {
      itemId: it.id,
      description: it.description || it.product?.name || "",
      unit: it.unit,
      ordered: it.quantity,
      received,
      rejected,
      balance,
      orderedValue: it.taxableValue || r2(it.quantity * it.unitPrice),
      receivedValue: r2(received * it.unitPrice),
      grns: Array.from(new Set(matched.map((g) => g.grnNumber))),
      remarks,
      status: received <= 0 ? "PENDING" : balance <= 0.0001 ? "RECEIVED" : "PARTIAL",
    };
  });
  const ordered = lines.reduce((a, l) => a + l.ordered, 0);
  const received = lines.reduce((a, l) => a + Math.min(l.received, l.ordered), 0);
  const overall = !lines.length || received <= 0 ? "PENDING" : lines.every((l) => l.status === "RECEIVED") ? "RECEIVED" : "PARTIAL";
  return {
    lines,
    overall,
    orderedQty: r2(ordered),
    receivedQty: r2(received),
    orderedValue: r2(lines.reduce((a, l) => a + l.orderedValue, 0)),
    receivedValue: r2(lines.reduce((a, l) => a + l.receivedValue, 0)),
    grnRemarks: po.goodsReceiptNotes.map((g) => g.remarks).filter(Boolean).join("; "),
  };
}

/** Moves an issued PO to PARTIALLY_RECEIVED / COMPLETED from its GRNs. */
export async function syncPoReceiptStatus(poId: string) {
  const po = await loadPurchaseOrder(poId);
  if (!po || po.status === "CANCELLED" || po.status === "DRAFT") return;
  const m = poGrnMatch(po);
  const status = m.overall === "RECEIVED" ? "COMPLETED" : m.overall === "PARTIAL" ? "PARTIALLY_RECEIVED" : "ISSUED";
  if (status !== po.status) await prisma.purchaseOrder.update({ where: { id: poId }, data: { status } });
}

export function poDocData(po: PO): PoDocData {
  return {
    poNumber: po.poNumber,
    orderDate: po.orderDate,
    supplierQuotationRef: po.supplierQuotationRef,
    quotationValidTill: po.quotationValidTill,
    requiredDeliveryDate: po.requiredDeliveryDate ?? po.expectedDeliveryDate,
    customerOrderRef: po.customerOrderRef,
    placeOfSupply: po.placeOfSupply,
    reverseCharge: po.reverseCharge,
    supplier: po.supplier,
    deliverToAddress: po.deliverToAddress,
    deliveryState: po.deliveryState,
    deliveryContact: po.deliveryContact,
    paymentTerms: po.paymentTerms,
    deliveryTerms: po.deliveryTerms,
    modeOfTransport: po.modeOfTransport,
    freightTerms: po.freightTerms,
    freightAmount: po.freightAmount,
    roundOff: po.roundOff,
    terms: po.terms,
    items: po.items.map((i) => ({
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
