import type { Prisma } from "@prisma/client";
import { prisma } from "./db";

type Tx = Prisma.TransactionClient;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const norm = (s: string | null | undefined) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

export type StockSource = "GRN" | "INVOICE" | "EXPORT_INVOICE" | "SALES_RETURN";

export interface StockLine {
  productId: string | null | undefined;
  description?: string | null;
  batchNumber?: string | null;
  quantity: number; // positive = receipt, negative = dispatch
  unit?: string | null;
  mfgDate?: Date | null;
  expiryDate?: Date | null;
}

/** Finds a product id by exact (normalised) name when a line has free text only. */
export async function resolveProductIds(tx: Tx, lines: { productId?: string | null; description?: string | null }[]) {
  const missing = lines.filter((l) => !l.productId && l.description).map((l) => l.description as string);
  if (!missing.length) return lines.map((l) => l.productId || null);
  // Switched-off products first, so an active product with the same name wins in the map below
  const products = await tx.product.findMany({ select: { id: true, name: true }, orderBy: { isActive: "asc" } });
  const byName = new Map(products.map((p) => [norm(p.name), p.id]));
  return lines.map((l) => l.productId || (l.description ? byName.get(norm(l.description)) || null : null));
}

/**
 * Posts stock movements for a document: receipts go into the named batch (created if new),
 * dispatches come out of the named batch, or FIFO by expiry when no batch is given.
 * Every movement is a StockAdjustment row tagged with the source document, dated on the document date.
 */
export async function postStock(
  tx: Tx,
  opts: { sourceType: StockSource; sourceId: string; documentRef: string; date: Date; userId: string; reason: string; supplierId?: string | null; lines: StockLine[] }
) {
  for (const line of opts.lines) {
    const qty = r3(line.quantity);
    if (!line.productId || !qty) continue;
    const productId = line.productId;
    const batchNo = (line.batchNumber || "").trim();
    const common = {
      productId,
      reason: opts.reason,
      documentRef: opts.documentRef,
      sourceType: opts.sourceType,
      sourceId: opts.sourceId,
      performedByUserId: opts.userId,
      createdAt: opts.date,
    };

    if (qty > 0 || batchNo) {
      // A specific batch (receipt, return, or dispatch of a named batch)
      const name = batchNo || "UNBATCHED";
      let batch = await tx.productBatch.findUnique({ where: { productId_batchNumber: { productId, batchNumber: name } } });
      if (!batch) {
        batch = await tx.productBatch.create({
          data: {
            productId,
            batchNumber: name,
            mfgDate: line.mfgDate ?? null,
            expiryDate: line.expiryDate ?? null,
            unit: line.unit || "KG",
            supplierId: opts.supplierId ?? null,
            currentQuantity: 0,
          },
        });
      }
      const before = batch.currentQuantity;
      const after = r3(before + qty);
      await tx.productBatch.update({ where: { id: batch.id }, data: { currentQuantity: after } });
      await tx.stockAdjustment.create({ data: { ...common, batchId: batch.id, type: qty > 0 ? "RECEIPT" : "DISPATCH", quantityChange: qty, quantityBefore: before, quantityAfter: after } });
      continue;
    }

    // Dispatch without a batch: FIFO by expiry, the remainder (if stock is short) goes negative on UNBATCHED
    let remaining = -qty;
    const batches = await tx.productBatch.findMany({ where: { productId, currentQuantity: { gt: 0 } }, orderBy: [{ expiryDate: "asc" }, { createdAt: "asc" }] });
    for (const b of batches) {
      if (remaining <= 0) break;
      const take = Math.min(b.currentQuantity, remaining);
      const after = r3(b.currentQuantity - take);
      await tx.productBatch.update({ where: { id: b.id }, data: { currentQuantity: after } });
      await tx.stockAdjustment.create({ data: { ...common, batchId: b.id, type: "DISPATCH", quantityChange: -take, quantityBefore: b.currentQuantity, quantityAfter: after } });
      remaining = r3(remaining - take);
    }
    if (remaining > 0) {
      await postStock(tx, { ...opts, lines: [{ ...line, batchNumber: "UNBATCHED", quantity: -remaining }] });
    }
  }
}

/** Undoes every movement a document posted (used before re-posting on edit, and on cancel / delete). */
export async function reverseStock(tx: Tx, sourceType: StockSource, sourceId: string) {
  const rows = await tx.stockAdjustment.findMany({ where: { sourceType, sourceId } });
  for (const r of rows) {
    if (r.batchId) {
      const b = await tx.productBatch.findUnique({ where: { id: r.batchId } });
      if (b) await tx.productBatch.update({ where: { id: b.id }, data: { currentQuantity: r3(b.currentQuantity - r.quantityChange) } });
    }
  }
  if (rows.length) await tx.stockAdjustment.deleteMany({ where: { sourceType, sourceId } });
  // Batches that only existed because of this document (now empty, no other movements, not on a challan) go too
  const batchIds = Array.from(new Set(rows.map((r) => r.batchId).filter((x): x is string => !!x)));
  if (batchIds.length) {
    await tx.productBatch.deleteMany({
      where: { id: { in: batchIds }, currentQuantity: 0, stockAdjustments: { none: {} }, challanItems: { none: {} } },
    });
  }
}

/** Re-posts a document's stock in one go. */
export async function repostStock(tx: Tx, opts: Parameters<typeof postStock>[1]) {
  await reverseStock(tx, opts.sourceType, opts.sourceId);
  await postStock(tx, opts);
}

// ---------------------------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------------------------

export async function closingStockMap() {
  const rows = await prisma.productBatch.groupBy({ by: ["productId"], _sum: { currentQuantity: true } });
  return new Map(rows.map((r) => [r.productId, r._sum.currentQuantity || 0]));
}

/**
 * Stock ledger for a period: opening (all movements before `from`), receipts and dispatches
 * within the period, and closing. Movement types: receipts are positive changes, dispatches negative.
 */
export async function stockLedger(from: Date, to: Date, opts: { categoryId?: string | null; onlyMoving?: boolean } = {}) {
  const products = await prisma.product.findMany({
    where: { isActive: true, ...(opts.categoryId ? { categoryId: opts.categoryId } : {}) },
    select: { id: true, sku: true, name: true, unitOfMeasurement: true, minimumStock: true, category: { select: { name: true } } },
    orderBy: [{ category: { sortOrder: "asc" } }, { name: "asc" }],
  });
  const before = await prisma.stockAdjustment.groupBy({ by: ["productId"], where: { createdAt: { lt: from } }, _sum: { quantityChange: true } });
  const within = await prisma.stockAdjustment.findMany({ where: { createdAt: { gte: from, lte: to } }, select: { productId: true, quantityChange: true, type: true } });
  const opening = new Map(before.map((b) => [b.productId, b._sum.quantityChange || 0]));
  const rec = new Map<string, number>();
  const dis = new Map<string, number>();
  const adj = new Map<string, number>();
  for (const m of within) {
    const isManual = !["RECEIPT", "DISPATCH"].includes(m.type);
    const target = isManual ? adj : m.quantityChange >= 0 ? rec : dis;
    target.set(m.productId, (target.get(m.productId) || 0) + (isManual ? m.quantityChange : Math.abs(m.quantityChange)));
  }
  const rows = products.map((p) => {
    const o = r3(opening.get(p.id) || 0);
    const r = r3(rec.get(p.id) || 0);
    const d = r3(dis.get(p.id) || 0);
    const a = r3(adj.get(p.id) || 0);
    return {
      productId: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category.name,
      unit: p.unitOfMeasurement,
      opening: o,
      receipts: r,
      dispatches: d,
      adjustments: a,
      closing: r3(o + r - d + a),
      minimumStock: p.minimumStock,
    };
  });
  return opts.onlyMoving ? rows.filter((r) => r.opening || r.receipts || r.dispatches || r.adjustments || r.closing) : rows;
}

/** Movement-by-movement ledger for one product. */
export async function productMovements(productId: string, from: Date, to: Date) {
  const opening = await prisma.stockAdjustment.aggregate({ where: { productId, createdAt: { lt: from } }, _sum: { quantityChange: true } });
  const moves = await prisma.stockAdjustment.findMany({
    where: { productId, createdAt: { gte: from, lte: to } },
    orderBy: { createdAt: "asc" },
    include: { batch: { select: { batchNumber: true } } },
  });
  let bal = r3(opening._sum.quantityChange || 0);
  return {
    opening: bal,
    rows: moves.map((m) => {
      bal = r3(bal + m.quantityChange);
      return { date: m.createdAt, type: m.type, documentRef: m.documentRef, batch: m.batch?.batchNumber || "", reason: m.reason, receipt: m.quantityChange > 0 ? m.quantityChange : 0, dispatch: m.quantityChange < 0 ? -m.quantityChange : 0, balance: bal };
    }),
    closing: bal,
  };
}

/**
 * Purchase requirement per product = accepted quotation qty − closing stock − open PO qty
 * (open PO qty = ordered on issued / partly received POs minus what the GRNs already accepted).
 * Accepted = quotations with status ACCEPTED (not yet invoiced) plus confirmed / issued proformas against them.
 */
export async function purchaseRequirement() {
  const accepted = await prisma.quotationItem.findMany({
    where: { productId: { not: null }, quotation: { status: "ACCEPTED" } },
    select: { productId: true, quantity: true, unit: true, quotation: { select: { quotationNumber: true, customer: { select: { name: true } } } } },
  });
  const openPos = await prisma.purchaseOrder.findMany({
    where: { status: { in: ["ISSUED", "PARTIALLY_RECEIVED"] } },
    select: {
      poNumber: true,
      items: { orderBy: { id: "asc" }, select: { productId: true, description: true, quantity: true } },
      goodsReceiptNotes: { select: { items: { orderBy: { id: "asc" }, select: { productId: true, materialDescription: true, acceptedQuantity: true } } } },
    },
  });
  const demand = new Map<string, { qty: number; refs: Set<string>; customers: Set<string> }>();
  for (const a of accepted) {
    const d = demand.get(a.productId!) || { qty: 0, refs: new Set<string>(), customers: new Set<string>() };
    d.qty += a.quantity;
    d.refs.add(a.quotation.quotationNumber);
    d.customers.add(a.quotation.customer.name);
    demand.set(a.productId!, d);
  }
  const onOrder = new Map<string, { qty: number; refs: Set<string> }>();
  for (const po of openPos) {
    const grnLines = po.goodsReceiptNotes.flatMap((g) => g.items);
    for (const it of po.items) {
      if (!it.productId) continue;
      const got = grnLines
        .filter((g) => (g.productId ? g.productId === it.productId : norm(g.materialDescription) === norm(it.description)))
        .reduce((s, g) => s + g.acceptedQuantity, 0);
      const open = Math.max(it.quantity - got, 0);
      if (open <= 0) continue;
      const o = onOrder.get(it.productId) || { qty: 0, refs: new Set<string>() };
      o.qty += open;
      o.refs.add(po.poNumber);
      onOrder.set(it.productId, o);
    }
  }
  const ids = Array.from(new Set([...demand.keys()]));
  if (!ids.length) return [];
  const stock = await closingStockMap();
  const products = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, sku: true, name: true, casNumber: true, unitOfMeasurement: true, category: { select: { name: true } } } });
  return products
    .map((p) => {
      const d = demand.get(p.id)!;
      const closing = r3(stock.get(p.id) || 0);
      const po = onOrder.get(p.id);
      const openPo = r3(po?.qty || 0);
      const required = r3(Math.max(d.qty - closing - openPo, 0));
      return {
        productId: p.id,
        sku: p.sku,
        name: p.name,
        casNumber: p.casNumber,
        category: p.category.name,
        unit: p.unitOfMeasurement,
        acceptedQty: r3(d.qty),
        closingStock: closing,
        openPoQty: openPo,
        requiredQty: required,
        quotations: Array.from(d.refs).join(", "),
        customers: Array.from(d.customers).join(", "),
        openPos: po ? Array.from(po.refs).join(", ") : "",
      };
    })
    .sort((a, b) => b.requiredQty - a.requiredQty || a.name.localeCompare(b.name));
}
