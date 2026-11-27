"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

// ---------------------------------------------------------------------------------------------
// Data helpers
// ---------------------------------------------------------------------------------------------
export interface LookupProduct {
  id: string;
  name: string;
  sku: string;
  casNumber: string | null;
  grade: string | null;
  unitOfMeasurement: string;
  category?: { name: string };
}
export interface LookupParty {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  gstin: string | null;
  isBlocked: boolean;
  blockReason: string | null;
}

export function useLookups(include: string) {
  const [data, setData] = useState<{ customers: LookupParty[]; suppliers: LookupParty[]; products: LookupProduct[] }>({ customers: [], suppliers: [], products: [] });
  useEffect(() => {
    fetch(`/api/lookups?include=${include}`)
      .then((r) => r.json())
      .then((j) => j.success && setData({ customers: j.customers, suppliers: j.suppliers, products: j.products }))
      .catch(() => undefined);
  }, [include]);
  return data;
}

export const money = (n: number | null | undefined) => `Rs. ${(Number(n) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const qtyFmt = (n: number | null | undefined) => (Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 });
export const dateIn = (d: string | Date | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : "");
export const dateOut = (d: string | Date | null | undefined) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");

export const STATES = [
  "36-Telangana", "37-Andhra Pradesh", "29-Karnataka", "33-Tamil Nadu", "27-Maharashtra", "24-Gujarat", "32-Kerala", "07-Delhi",
  "09-Uttar Pradesh", "08-Rajasthan", "23-Madhya Pradesh", "22-Chhattisgarh", "21-Odisha", "19-West Bengal", "10-Bihar", "20-Jharkhand",
  "06-Haryana", "03-Punjab", "02-Himachal Pradesh", "05-Uttarakhand", "01-Jammu and Kashmir", "18-Assam", "30-Goa", "34-Puducherry",
  "04-Chandigarh", "26-Dadra and Nagar Haveli and Daman and Diu", "35-Andaman and Nicobar Islands", "38-Ladakh", "31-Lakshadweep",
  "11-Sikkim", "12-Arunachal Pradesh", "13-Nagaland", "14-Manipur", "15-Mizoram", "16-Tripura", "17-Meghalaya", "97-Other Territory", "96-Other Country",
];

/** Best guess of the place of supply from a party's state text. */
export function guessPlaceOfSupply(state: string | null | undefined, country?: string | null) {
  if (country && country.trim() && country.trim().toLowerCase() !== "india") return "96-Other Country";
  const s = (state || "").trim().toLowerCase();
  if (!s) return "36-Telangana";
  return STATES.find((x) => x.toLowerCase().includes(s) || s.includes(x.slice(3).toLowerCase())) || "36-Telangana";
}

// ---------------------------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------------------------
export const inputCls =
  "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00488F]/20 focus:border-[#00488F] disabled:bg-slate-50";

export function F({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block text-[11px] font-semibold text-slate-600 ${className}`}>
      {label}
      <div className="mt-1">{children}</div>
    </label>
  );
}

export function TI(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputCls} ${props.className || ""}`} />;
}

export function TA(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...props} className={`${inputCls} ${props.className || ""}`} />;
}

export function Sel({ options, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { options: (string | { value: string; label: string })[] }) {
  return (
    <select {...props} className={`${inputCls} ${props.className || ""}`}>
      {options.map((o) => (typeof o === "string" ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
    </select>
  );
}

export function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-100 bg-slate-50/70 rounded-t-xl">
        <h4 className="text-xs font-bold uppercase tracking-wide text-[#00488F]">{title}</h4>
        {right}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Line items
// ---------------------------------------------------------------------------------------------
export interface DocItem {
  productId: string | null;
  description: string;
  specification: string;
  casNumber: string;
  hsnCode: string;
  packing: string;
  quantity: number | string;
  unit: string;
  unitPrice: number | string;
  gstRate: number | string;
}

export const blankItem = (): DocItem => ({ productId: null, description: "", specification: "", casNumber: "", hsnCode: "", packing: "", quantity: "", unit: "KG", unitPrice: "", gstRate: 18 });

export function toDocItems(rows: Array<Partial<Record<keyof DocItem, unknown>> & { product?: { name: string } | null }>): DocItem[] {
  return rows.map((r) => ({
    productId: (r.productId as string) || null,
    description: (r.description as string) || r.product?.name || "",
    specification: (r.specification as string) || "",
    casNumber: (r.casNumber as string) || "",
    hsnCode: (r.hsnCode as string) || "",
    packing: (r.packing as string) || "",
    quantity: (r.quantity as number) ?? "",
    unit: (r.unit as string) || "KG",
    unitPrice: (r.unitPrice as number) ?? "",
    gstRate: (r.gstRate as number) ?? 18,
  }));
}

const n = (v: unknown) => Number(v) || 0;

export function DocItemsEditor({ items, onChange, products, priceLabel = "Rate (Rs.)" }: { items: DocItem[]; onChange: (items: DocItem[]) => void; products: LookupProduct[]; priceLabel?: string }) {
  const byName = useMemo(() => new Map(products.map((p) => [p.name.toLowerCase(), p])), [products]);
  const set = (i: number, patch: Partial<DocItem>) => onChange(items.map((it, k) => (k === i ? { ...it, ...patch } : it)));
  const pickProduct = (i: number, text: string) => {
    const p = byName.get(text.trim().toLowerCase());
    if (p) {
      const cur = items[i];
      set(i, { description: p.name, productId: p.id, casNumber: p.casNumber || cur.casNumber, specification: cur.specification || p.grade || "", unit: p.unitOfMeasurement || cur.unit });
    } else set(i, { description: text, productId: null });
  };
  const listId = "doc-product-list";
  return (
    <div className="space-y-2">
      <datalist id={listId}>
        {products.map((p) => (
          <option key={p.id} value={p.name}>{[p.category?.name, p.casNumber ? `CAS ${p.casNumber}` : ""].filter(Boolean).join(" · ")}</option>
        ))}
      </datalist>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-[980px] w-full text-xs">
          <thead className="bg-[#00488F] text-white">
            <tr>
              {["#", "Product (type to search master)", "Grade / Spec", "CAS No.", "HSN", "Packing", "Qty", "Unit", priceLabel, "GST %", "Amount", ""].map((h) => (
                <th key={h} className="px-2 py-2 text-left font-semibold whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i} className="border-t border-slate-100 align-top">
                <td className="px-2 py-1.5 text-slate-500">{i + 1}</td>
                <td className="px-1 py-1 w-[230px]">
                  <input list={listId} className={inputCls} value={it.description} onChange={(e) => pickProduct(i, e.target.value)} placeholder="Product name" />
                  {it.productId ? <span className="text-[10px] text-emerald-700">✓ linked to product master</span> : it.description ? <span className="text-[10px] text-amber-700">free text (not in master)</span> : null}
                </td>
                <td className="px-1 py-1 w-[110px]"><input className={inputCls} value={it.specification} onChange={(e) => set(i, { specification: e.target.value })} placeholder="IP / BP / USP" /></td>
                <td className="px-1 py-1 w-[100px]"><input className={inputCls} value={it.casNumber} onChange={(e) => set(i, { casNumber: e.target.value })} /></td>
                <td className="px-1 py-1 w-[80px]"><input className={inputCls} value={it.hsnCode} onChange={(e) => set(i, { hsnCode: e.target.value })} /></td>
                <td className="px-1 py-1 w-[100px]"><input className={inputCls} value={it.packing} onChange={(e) => set(i, { packing: e.target.value })} placeholder="25 kg drum" /></td>
                <td className="px-1 py-1 w-[80px]"><input type="number" min="0" step="any" className={inputCls} value={it.quantity} onChange={(e) => set(i, { quantity: e.target.value })} /></td>
                <td className="px-1 py-1 w-[66px]"><input className={inputCls} value={it.unit} onChange={(e) => set(i, { unit: e.target.value })} /></td>
                <td className="px-1 py-1 w-[96px]"><input type="number" min="0" step="any" className={inputCls} value={it.unitPrice} onChange={(e) => set(i, { unitPrice: e.target.value })} /></td>
                <td className="px-1 py-1 w-[70px]">
                  <select className={inputCls} value={String(it.gstRate)} onChange={(e) => set(i, { gstRate: e.target.value })}>
                    {["0", "5", "12", "18", "28"].map((g) => <option key={g} value={g}>{g}%</option>)}
                  </select>
                </td>
                <td className="px-2 py-2 text-right font-semibold text-slate-800 whitespace-nowrap">{(n(it.quantity) * n(it.unitPrice)).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td className="px-1 py-1">
                  <button type="button" onClick={() => onChange(items.filter((_, k) => k !== i))} className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50" aria-label="Remove line">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" onClick={() => onChange([...items, blankItem()])} className="inline-flex items-center gap-1 text-xs font-semibold text-[#00488F] hover:underline">
        <Plus className="w-3.5 h-3.5" /> Add line
      </button>
    </div>
  );
}

export function computeTotals(items: DocItem[], placeOfSupply: string, freight: unknown = 0, roundOff: unknown = 0) {
  const taxable = items.reduce((s, i) => s + n(i.quantity) * n(i.unitPrice), 0);
  const gst = items.reduce((s, i) => s + (n(i.quantity) * n(i.unitPrice) * n(i.gstRate)) / 100, 0);
  const intra = (placeOfSupply || "36").slice(0, 2) === "36";
  return { taxable, cgst: intra ? gst / 2 : 0, sgst: intra ? gst / 2 : 0, igst: intra ? 0 : gst, gst, total: taxable + gst + n(freight) + n(roundOff) };
}

export function TotalsBox({ items, placeOfSupply, freight, roundOff, totalLabel = "Grand Total" }: { items: DocItem[]; placeOfSupply: string; freight?: unknown; roundOff?: unknown; totalLabel?: string }) {
  const t = computeTotals(items, placeOfSupply, freight, roundOff);
  const row = (l: string, v: number, strong = false) => (
    <div className={`flex justify-between gap-6 ${strong ? "border-t border-slate-200 pt-1.5 mt-1 text-sm font-bold text-[#00488F]" : "text-xs text-slate-600"}`}>
      <span>{l}</span>
      <span className="tabular-nums">{money(v)}</span>
    </div>
  );
  return (
    <div className="w-full sm:w-80 ml-auto rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
      {row("Taxable value", t.taxable)}
      {t.igst ? row("IGST", t.igst) : (
        <>
          {row("CGST", t.cgst)}
          {row("SGST", t.sgst)}
        </>
      )}
      {n(freight) ? row("Freight / other", n(freight)) : null}
      {n(roundOff) ? row("Round off", n(roundOff)) : null}
      {row(totalLabel, t.total, true)}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Misc
// ---------------------------------------------------------------------------------------------
const PILL: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700",
  SENT: "bg-sky-100 text-sky-800",
  ISSUED: "bg-sky-100 text-sky-800",
  ACCEPTED: "bg-emerald-100 text-emerald-800",
  CONFIRMED: "bg-emerald-100 text-emerald-800",
  COMPLETED: "bg-emerald-100 text-emerald-800",
  RECEIVED: "bg-emerald-100 text-emerald-800",
  PAID: "bg-emerald-100 text-emerald-800",
  INVOICED: "bg-violet-100 text-violet-800",
  PARTIALLY_RECEIVED: "bg-amber-100 text-amber-800",
  PARTIAL: "bg-amber-100 text-amber-800",
  PARTIALLY_PAID: "bg-amber-100 text-amber-800",
  PENDING: "bg-slate-100 text-slate-700",
  UNPAID: "bg-rose-50 text-rose-700",
  REJECTED: "bg-rose-100 text-rose-800",
  EXPIRED: "bg-orange-100 text-orange-800",
  CANCELLED: "bg-rose-100 text-rose-800",
  OVERDUE: "bg-rose-600 text-white",
};
export function Pill({ s, label }: { s: string; label?: string }) {
  return <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide whitespace-nowrap ${PILL[s] || "bg-slate-100 text-slate-700"}`}>{label || s.replace(/_/g, " ")}</span>;
}

export function Banner({ kind, msg, onClose }: { kind: "error" | "ok"; msg: string | null; onClose?: () => void }) {
  if (!msg) return null;
  return (
    <div className={`flex items-start justify-between gap-3 rounded-lg px-3 py-2 text-sm ${kind === "error" ? "bg-rose-50 text-rose-800 border border-rose-200" : "bg-emerald-50 text-emerald-800 border border-emerald-200"}`}>
      <span>{msg}</span>
      {onClose && <button onClick={onClose} className="text-xs opacity-70 hover:opacity-100">✕</button>}
    </div>
  );
}

/** Wide full-screen-ish panel for long document forms. */
export function DocPanel({ open, title, subtitle, onClose, children, footer }: { open: boolean; title: string; subtitle?: string; onClose: () => void; children: React.ReactNode; footer: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-6">
      <div className="w-full max-w-7xl bg-slate-50 rounded-xl shadow-2xl flex flex-col overflow-hidden" role="dialog" aria-modal="true">
        <div className="flex items-center justify-between px-5 py-3 bg-white border-b border-slate-200">
          <div>
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="px-2 py-1 rounded text-slate-500 hover:bg-slate-100" aria-label="Close">✕</button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4">{children}</div>
        <div className="px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-end gap-2">{footer}</div>
      </div>
    </div>
  );
}

export const itemsForApi = (items: DocItem[]) =>
  items
    .filter((i) => i.description.trim() && n(i.quantity) > 0)
    .map((i) => ({ ...i, quantity: n(i.quantity), unitPrice: n(i.unitPrice), gstRate: n(i.gstRate) }));
