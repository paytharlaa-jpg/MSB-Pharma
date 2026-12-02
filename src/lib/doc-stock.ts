import type { Prisma } from "@prisma/client";
import { repostStock, resolveProductIds } from "./stock";

type Tx = Prisma.TransactionClient;

/** Supplier of the linked PO (keeps GRN → supplier → PO consistent). */
export async function poSupplierId(tx: Tx, purchaseOrderId: string | null | undefined) {
  if (!purchaseOrderId) return null;
  const po = await tx.purchaseOrder.findUnique({ where: { id: purchaseOrderId }, select: { supplierId: true } });
  return po?.supplierId ?? null;
}

/**
 * Receipts into stock from a GRN: accepted quantity of every line that matches a product
 * (picked on the form, or same name as in the product master). A QC-rejected GRN posts nothing.
 */
export async function postGrnStock(tx: Tx, grnId: string, userId: string) {
  const grn = await tx.goodsReceiptNote.findUnique({ where: { id: grnId }, include: { items: { orderBy: { id: "asc" } } } });
  if (!grn) return;
  const ids = await resolveProductIds(tx, grn.items.map((i) => ({ productId: i.productId, description: i.materialDescription })));
  for (let k = 0; k < grn.items.length; k++) {
    if (ids[k] && ids[k] !== grn.items[k].productId) await tx.gRNItem.update({ where: { id: grn.items[k].id }, data: { productId: ids[k] } });
  }
  const skip = grn.status === "CANCELLED" || grn.qcStatus === "REJECTED";
  await repostStock(tx, {
    sourceType: "GRN",
    sourceId: grn.id,
    documentRef: grn.grnNumber,
    date: grn.receiptDate,
    userId,
    supplierId: grn.supplierId,
    reason: `Goods received – ${grn.supplierName}`,
    lines: skip
      ? []
      : grn.items.map((i, k) => ({
          productId: ids[k],
          batchNumber: i.batchNumber || null,
          quantity: i.acceptedQuantity,
          unit: i.unit,
          mfgDate: i.mfgDate,
          expiryDate: i.expiryDate,
        })),
  });
}

/** Dispatch from stock for a tax invoice (lines matched to the product master by name). */
export async function postInvoiceStock(tx: Tx, invoiceId: string, userId: string) {
  const inv = await tx.invoice.findUnique({ where: { id: invoiceId }, include: { items: { orderBy: { id: "asc" } } } });
  if (!inv) return;
  const ids = await resolveProductIds(tx, inv.items.map((i) => ({ productId: i.productId, description: i.description })));
  for (let k = 0; k < inv.items.length; k++) {
    if (ids[k] && ids[k] !== inv.items[k].productId) await tx.invoiceItem.update({ where: { id: inv.items[k].id }, data: { productId: ids[k] } });
  }
  await repostStock(tx, {
    sourceType: "INVOICE",
    sourceId: inv.id,
    documentRef: inv.invoiceNumber,
    date: inv.invoiceDate,
    userId,
    reason: `Dispatched – ${inv.customerName}`,
    lines: inv.status === "CANCELLED" ? [] : inv.items.map((i, k) => ({ productId: ids[k], batchNumber: i.batchNumber, quantity: -i.quantity, unit: i.unit })),
  });
}

/** Dispatch from stock for an export invoice. */
export async function postExportStock(tx: Tx, exportId: string, userId: string) {
  const inv = await tx.exportInvoice.findUnique({ where: { id: exportId }, include: { items: { orderBy: { id: "asc" } } } });
  if (!inv) return;
  const ids = await resolveProductIds(tx, inv.items.map((i) => ({ productId: i.productId, description: i.description })));
  for (let k = 0; k < inv.items.length; k++) {
    if (ids[k] && ids[k] !== inv.items[k].productId) await tx.exportInvoiceItem.update({ where: { id: inv.items[k].id }, data: { productId: ids[k] } });
  }
  await repostStock(tx, {
    sourceType: "EXPORT_INVOICE",
    sourceId: inv.id,
    documentRef: inv.invoiceNumber,
    date: inv.invoiceDate,
    userId,
    reason: `Exported – ${inv.consigneeName}`,
    lines: inv.status === "CANCELLED" ? [] : inv.items.map((i, k) => ({ productId: ids[k], batchNumber: i.batchNumber, quantity: -i.netWeight })),
  });
}

/** Sales return: goods come back into stock only when QC says "Accept & restock". */
export async function postReturnStock(tx: Tx, returnId: string, userId: string) {
  const sr = await tx.salesReturn.findUnique({ where: { id: returnId }, include: { items: { orderBy: { id: "asc" } } } });
  if (!sr) return;
  const ids = await resolveProductIds(tx, sr.items.map((i) => ({ productId: i.productId, description: i.description })));
  for (let k = 0; k < sr.items.length; k++) {
    if (ids[k] && ids[k] !== sr.items[k].productId) await tx.salesReturnItem.update({ where: { id: sr.items[k].id }, data: { productId: ids[k] } });
  }
  await repostStock(tx, {
    sourceType: "SALES_RETURN",
    sourceId: sr.id,
    documentRef: sr.returnNumber,
    date: sr.dateReceived ?? sr.returnDate,
    userId,
    reason: `Sales return – ${sr.customerName}`,
    lines: sr.qcDisposition === "ACCEPT_RESTOCK" ? sr.items.map((i, k) => ({ productId: ids[k], batchNumber: i.batchNumber, quantity: i.quantity, unit: i.unit })) : [],
  });
}
