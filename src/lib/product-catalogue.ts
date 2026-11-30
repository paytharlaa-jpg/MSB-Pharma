import type { PrismaClient, Prisma } from "@prisma/client";
import { CATEGORY_DEFS, ImportedProduct } from "./product-import";

type Tx = Prisma.TransactionClient | PrismaClient;

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "category";

/** SKU prefix for a category (known ones fixed, others from the first letters). */
export function skuPrefix(categoryName: string): string {
  const known = CATEGORY_DEFS.find((d) => d.name.toLowerCase() === categoryName.toLowerCase());
  if (known) return known.prefix;
  const words = categoryName.replace(/['’]s\b/gi, "").replace(/[^A-Za-z ]/g, " ").split(/\s+/).filter(Boolean);
  if (!words.length) return "PRD";
  const initials = words.map((w) => w[0]).join("");
  // Three or more words: initials (e.g. "Active Pharma Ingredients" -> API); otherwise the first word ("Veterinary API's" -> VET)
  return (initials.length >= 3 ? initials.slice(0, 3) : words[0].slice(0, 3).padEnd(3, "X")).toUpperCase();
}

/** Next free SKU number for a prefix (e.g. API-024). */
export async function nextSku(tx: Tx, prefix: string): Promise<string> {
  const rows = await tx.product.findMany({ where: { sku: { startsWith: `${prefix}-` } }, select: { sku: true } });
  const max = rows.reduce((m, r) => Math.max(m, Number(r.sku.slice(prefix.length + 1)) || 0), 0);
  return `${prefix}-${String(max + 1).padStart(3, "0")}`;
}

async function ensureCategory(tx: Tx, name: string, cache: Map<string, string>): Promise<string> {
  const key = name.toLowerCase();
  if (cache.has(key)) return cache.get(key)!;
  const def = CATEGORY_DEFS.find((d) => d.name.toLowerCase() === key);
  const slug = def?.slug ?? slugify(name);
  const existing = (await tx.productCategory.findFirst({ where: { OR: [{ slug }, { name }] } })) ?? null;
  const cat =
    existing ??
    (await tx.productCategory.create({
      data: { name: def?.name ?? name, slug, description: def?.description, sortOrder: (await tx.productCategory.count()) + 1 },
    }));
  cache.set(key, cat.id);
  return cat.id;
}

/**
 * Detaches products from documents (lines keep the product name as text) and deletes them,
 * along with their stock batches and movements.
 */
export async function removeProducts(tx: Tx, ids: string[]) {
  if (!ids.length) return 0;
  const old = await tx.product.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  const nameOf = new Map(old.map((p) => [p.id, p.name]));
  for (const it of await tx.quotationItem.findMany({ where: { productId: { in: ids } } }))
    await tx.quotationItem.update({ where: { id: it.id }, data: { description: it.description || nameOf.get(it.productId!) || "", productId: null } });
  for (const it of await tx.purchaseOrderItem.findMany({ where: { productId: { in: ids } } }))
    await tx.purchaseOrderItem.update({ where: { id: it.id }, data: { description: it.description || nameOf.get(it.productId!) || "", productId: null } });
  for (const it of await tx.deliveryChallanItem.findMany({ where: { productId: { in: ids } } }))
    await tx.deliveryChallanItem.update({ where: { id: it.id }, data: { description: it.description || nameOf.get(it.productId!) || "", productId: null, batchId: null } });
  for (const it of await tx.invoiceItem.findMany({ where: { productId: { in: ids } } }))
    await tx.invoiceItem.update({ where: { id: it.id }, data: { description: it.description || nameOf.get(it.productId!) || "", productId: null } });
  await tx.gRNItem.updateMany({ where: { productId: { in: ids } }, data: { productId: null } });
  await tx.proformaItem.updateMany({ where: { productId: { in: ids } }, data: { productId: null } });
  await tx.exportInvoiceItem.updateMany({ where: { productId: { in: ids } }, data: { productId: null } });
  await tx.salesReturnItem.updateMany({ where: { productId: { in: ids } }, data: { productId: null } });
  await tx.stockAdjustment.deleteMany({ where: { productId: { in: ids } } });
  await tx.productBatch.deleteMany({ where: { productId: { in: ids } } });
  const r = await tx.product.deleteMany({ where: { id: { in: ids } } });
  return r.count;
}

/**
 * Imports products. mode "append" adds only names not already in that category;
 * mode "replace" removes every existing product first.
 */
export async function importProducts(tx: Tx, products: ImportedProduct[], mode: "append" | "replace") {
  let removed = 0;
  if (mode === "replace") {
    const all = await tx.product.findMany({ select: { id: true } });
    removed = await removeProducts(
      tx,
      all.map((p) => p.id)
    );
  }
  const catCache = new Map<string, string>();
  const existing = await tx.product.findMany({ select: { name: true, categoryId: true } });
  const seen = new Set(existing.map((p) => `${p.categoryId}|${p.name.toLowerCase()}`));
  const counters = new Map<string, number>();
  let added = 0;
  let skipped = 0;
  for (const p of products) {
    const categoryId = await ensureCategory(tx, p.category, catCache);
    const key = `${categoryId}|${p.name.toLowerCase()}`;
    if (mode === "append" && seen.has(key)) {
      skipped++;
      continue;
    }
    seen.add(key);
    const prefix = skuPrefix(p.category);
    if (!counters.has(prefix)) counters.set(prefix, Number((await nextSku(tx, prefix)).slice(prefix.length + 1)) - 1);
    const n = counters.get(prefix)! + 1;
    counters.set(prefix, n);
    await tx.product.create({
      data: {
        sku: `${prefix}-${String(n).padStart(3, "0")}`,
        name: p.name,
        categoryId,
        casNumber: p.casNumber,
        grade: p.grade,
        therapeuticCategory: p.therapeuticCategory,
        subCategory: p.subCategory,
        strength: p.strength,
        ihDmf: p.ihDmf,
        unitOfMeasurement: p.unitOfMeasurement || (p.category === "Impurities" ? "MG" : "KG"),
      },
    });
    added++;
  }
  return { added, skipped, removed };
}
