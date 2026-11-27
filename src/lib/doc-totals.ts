import { NextResponse } from "next/server";

/** Intra-state (Telangana, code 36) => CGST + SGST, otherwise IGST. */
export const isIntraState = (placeOfSupply: string | null | undefined) => (placeOfSupply || "36").trim().slice(0, 2) === "36";

const num = (v: unknown, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
const r2 = (n: number) => Math.round(n * 100) / 100;
const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export interface DocLineInput {
  productId?: string | null;
  description?: string | null;
  specification?: string | null;
  casNumber?: string | null;
  hsnCode?: string | null;
  packing?: string | null;
  quantity: number;
  unit?: string | null;
  unitPrice: number;
  gstRate?: number | null;
}

export interface DocLine {
  productId: string | null;
  description: string;
  specification: string | null;
  casNumber: string | null;
  hsnCode: string | null;
  packing: string | null;
  quantity: number;
  unit: string;
  unitPrice: number;
  gstRate: number;
  taxableValue: number;
  gstAmount: number;
}

/** Normalises posted line items (quotation / proforma / PO). Product name fills a blank description. */
export function normaliseLines(raw: unknown, productNames: Map<string, string>): DocLine[] {
  if (!Array.isArray(raw)) return [];
  const out: DocLine[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const productId = s(r.productId);
    const description = s(r.description) || (productId ? productNames.get(productId) || "" : "");
    const quantity = num(r.quantity);
    if (!description || quantity <= 0) continue;
    const unitPrice = num(r.unitPrice);
    const gstRate = num(r.gstRate, 18);
    const taxableValue = r2(quantity * unitPrice);
    out.push({
      productId: productId && productNames.has(productId) ? productId : null,
      description,
      specification: s(r.specification),
      casNumber: s(r.casNumber),
      hsnCode: s(r.hsnCode),
      packing: s(r.packing),
      quantity,
      unit: s(r.unit) || "KG",
      unitPrice,
      gstRate,
      taxableValue,
      gstAmount: r2((taxableValue * gstRate) / 100),
    });
  }
  return out;
}

export function docTotals(lines: { taxableValue: number; gstAmount: number }[], placeOfSupply: string, freight = 0, roundOff = 0) {
  const taxable = r2(lines.reduce((a, l) => a + l.taxableValue, 0));
  const gst = r2(lines.reduce((a, l) => a + l.gstAmount, 0));
  const intra = isIntraState(placeOfSupply);
  const cgst = intra ? r2(gst / 2) : 0;
  const sgst = intra ? r2(gst - cgst) : 0;
  const igst = intra ? 0 : gst;
  return { taxable, gst, cgst, sgst, igst, grand: r2(taxable + gst + num(freight) + num(roundOff)) };
}

export const parseDate = (v: unknown) => {
  if (!v) return null;
  const d = new Date(String(v));
  return isNaN(d.getTime()) ? null : d;
};
export const str = s;
export const toNum = num;

export function pdfResponse(buf: ArrayBuffer, filename: string, inline = true) {
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename.replace(/[^\w.-]+/g, "_")}"`,
    },
  });
}

export function xlsxResponse(buf: ArrayBuffer | Buffer | Uint8Array, filename: string) {
  return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

export async function productNameMap(prisma: { product: { findMany: (a: object) => Promise<{ id: string; name: string }[]> } }, raw: unknown) {
  const ids = Array.isArray(raw) ? (raw as Record<string, unknown>[]).map((r) => r.productId).filter((x): x is string => typeof x === "string" && !!x) : [];
  if (!ids.length) return new Map<string, string>();
  const rows = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  return new Map(rows.map((r) => [r.id, r.name]));
}
