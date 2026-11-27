"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Ship, Plus, Pencil, Trash2, Download, Eye, Search, RefreshCw, FileSpreadsheet, Package } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useCurrentUser } from "@/components/dashboard/useCurrentUser";
import { useLookups, DocPanel, Section, F, TI, TA, Sel, Pill, Banner, inputCls, qtyFmt, dateIn, dateOut } from "@/components/dashboard/DocForm";

interface ExItem {
  productId: string | null;
  description: string;
  hsCode: string;
  batchNumber: string;
  mfgDate: string;
  expDate: string;
  packing: string;
  packages: string;
  packageCount: number | string;
  netWeight: number | string;
  tareWeight: number | string;
  grossWeight: number | string;
  rate: number | string;
}
const blankEx = (): ExItem => ({ productId: null, description: "", hsCode: "", batchNumber: "", mfgDate: "", expDate: "", packing: "25 kg HDPE drum", packages: "", packageCount: "", netWeight: "", tareWeight: "", grossWeight: "", rate: "" });

interface ExRow {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  packingListNumber: string | null;
  consigneeName: string;
  consigneeCountry: string | null;
  finalDestination: string | null;
  currency: string;
  totalValue: number;
  totalPackages: number;
  totalNetWeight: number;
  totalGrossWeight: number;
  status: string;
  items: Array<Record<string, unknown> & { description: string; netWeight: number }>;
  [k: string]: unknown;
}

const emptyForm = () => ({
  invoiceDate: dateIn(new Date()),
  packingListDate: dateIn(new Date()),
  buyerOrderRef: "",
  proformaRef: "",
  lutArn: "",
  otherReference: "",
  consigneeName: "",
  consigneeAddress: "",
  consigneeCountry: "",
  consigneeContact: "",
  consigneeTaxId: "",
  buyerSame: true,
  buyerName: "",
  buyerAddress: "",
  buyerCountry: "",
  buyerContact: "",
  manufacturerName: "",
  manufacturerAddress: "",
  countryOfOrigin: "India",
  finalDestination: "",
  placeOfReceipt: "",
  portOfLoading: "Nhava Sheva (JNPT), India",
  portOfDischarge: "",
  incoterms: "FOB",
  paymentTerms: "100% advance by T/T",
  modeOfShipment: "Sea",
  vesselFlightNo: "",
  containerNo: "",
  marksAndNumbers: "",
  packagesDescription: "",
  currency: "USD",
  freight: "" as number | string,
  insurance: "" as number | string,
  packageDimensions: "",
  totalVolume: "",
  storageCondition: "Store below 25°C, in a dry place, away from light",
  declaration: "",
  status: "ISSUED",
});
type Form = ReturnType<typeof emptyForm>;
const n = (v: unknown) => Number(v) || 0;

export default function ExportInvoicesPage() {
  const { canEdit } = useCurrentUser();
  const { customers, products } = useLookups("customers,products");
  const [rows, setRows] = useState<ExRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ExRow | null>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [items, setItems] = useState<ExItem[]>([blankEx()]);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const byName = useMemo(() => new Map(products.map((p) => [p.name.toLowerCase(), p])), [products]);
  const foreign = useMemo(() => customers.filter((c) => c.country && c.country.toLowerCase() !== "india"), [customers]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const j = await fetch(`/api/export-invoices${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`).then((r) => r.json());
      if (j.success) setRows(j.exportInvoices);
      else setMsg({ kind: "error", text: j.error || "Could not load" });
    } finally {
      setLoading(false);
    }
  }, [q]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const setItem = (i: number, patch: Partial<ExItem>) => setItems((list) => list.map((it, k) => (k === i ? { ...it, ...patch } : it)));

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm());
    setItems([blankEx()]);
    setFormErr(null);
    setOpen(true);
  };
  const openEdit = (r: ExRow) => {
    const f = emptyForm();
    (Object.keys(f) as (keyof Form)[]).forEach((k) => {
      const v = r[k];
      if (v !== undefined && v !== null) (f as Record<string, unknown>)[k] = v;
    });
    f.invoiceDate = dateIn(r.invoiceDate);
    f.packingListDate = dateIn((r.packingListDate as string) || r.invoiceDate);
    f.freight = (r.freight as number) || "";
    f.insurance = (r.insurance as number) || "";
    setEditing(r);
    setForm(f);
    setItems(
      r.items.map((i) => ({
        productId: (i.productId as string) || null,
        description: i.description,
        hsCode: (i.hsCode as string) || "",
        batchNumber: (i.batchNumber as string) || "",
        mfgDate: dateIn(i.mfgDate as string),
        expDate: dateIn(i.expDate as string),
        packing: (i.packing as string) || "",
        packages: (i.packages as string) || "",
        packageCount: (i.packageCount as number) || "",
        netWeight: i.netWeight,
        tareWeight: (i.tareWeight as number) || "",
        grossWeight: (i.grossWeight as number) || "",
        rate: (i.rate as number) || "",
      }))
    );
    setFormErr(null);
    setOpen(true);
  };

  const pickConsignee = (id: string) => {
    const c = customers.find((x) => x.id === id);
    if (!c) return;
    set({
      consigneeName: c.name,
      consigneeAddress: [c.address, c.city, c.state].filter(Boolean).join(", "),
      consigneeCountry: c.country || "",
      consigneeContact: [c.contactPerson, c.phone, c.email].filter(Boolean).join(" / "),
      finalDestination: c.country || form.finalDestination,
    });
  };

  const fob = items.reduce((a, i) => a + n(i.netWeight) * n(i.rate), 0);
  const totals = {
    pkgs: items.reduce((a, i) => a + n(i.packageCount), 0),
    net: items.reduce((a, i) => a + n(i.netWeight), 0),
    gross: items.reduce((a, i) => a + (n(i.grossWeight) || n(i.netWeight) + n(i.tareWeight)), 0),
  };

  const save = async () => {
    setFormErr(null);
    if (!form.consigneeName.trim()) return setFormErr("Enter the consignee");
    const lines = items.filter((i) => i.description.trim() && n(i.netWeight) > 0);
    if (!lines.length) return setFormErr("Add at least one product with net quantity");
    setSaving(true);
    try {
      const res = await fetch(editing ? `/api/export-invoices/${editing.id}` : "/api/export-invoices", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, items: lines }),
      });
      const j = await res.json();
      if (!res.ok) return setFormErr(j.error || "Could not save");
      setOpen(false);
      setMsg({ kind: "ok", text: editing ? `${editing.invoiceNumber} updated` : `Export invoice ${j.exportInvoice.invoiceNumber} and packing list ${j.exportInvoice.packingListNumber} created` });
      load();
    } finally {
      setSaving(false);
    }
  };

  const remove = async (r: ExRow) => {
    if (!confirm(`Delete export invoice ${r.invoiceNumber} and its packing list? Stock dispatched on it is put back.`)) return;
    const res = await fetch(`/api/export-invoices/${r.id}`, { method: "DELETE" });
    setMsg(res.ok ? { kind: "ok", text: `${r.invoiceNumber} deleted` } : { kind: "error", text: (await res.json()).error });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2"><Ship className="w-6 h-6 text-[#00488F]" /> Export Invoices &amp; Packing Lists</h1>
          <p className="text-sm text-slate-500">One entry gives both documents in the client formats: Export Invoice (MSB/E/26-27/NNN) and Packing List (MSB/PL/2026-27/NNN).</p>
        </div>
        <div className="flex gap-2">
          <a href="/api/registers/export-invoices" className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"><FileSpreadsheet className="w-4 h-4" /> Export Register</a>
          <Button variant="outline" size="sm" onClick={load}><RefreshCw className="w-3.5 h-3.5" /></Button>
          {canEdit && <Button size="sm" onClick={openNew}><Plus className="w-4 h-4" /> New Export Invoice</Button>}
        </div>
      </div>
      {msg && <Banner kind={msg.kind} msg={msg.text} onClose={() => setMsg(null)} />}
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400" />
        <input className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-slate-300" placeholder="Search invoice / packing list no., consignee" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={Ship} title="No export invoices" description="Create an export invoice; its packing list is generated from the same entry." />
        ) : (
          <table className="w-full text-sm min-w-[1050px]">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>{["Export Invoice / Date", "Packing List", "Consignee", "Products", "Packages / Net / Gross", "Value", "Status", "Documents", ""].map((h) => <th key={h} className="px-3 py-2.5 text-left font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-slate-100 align-top hover:bg-slate-50/60">
                  <td className="px-3 py-2.5"><div className="font-semibold text-[#00488F]">{r.invoiceNumber}</div><div className="text-xs text-slate-500">{dateOut(r.invoiceDate)}</div></td>
                  <td className="px-3 py-2.5 text-xs font-semibold text-slate-700">{r.packingListNumber || "—"}</td>
                  <td className="px-3 py-2.5"><div className="font-medium">{r.consigneeName}</div><div className="text-xs text-slate-500">{r.consigneeCountry || r.finalDestination || ""}</div></td>
                  <td className="px-3 py-2.5 text-xs max-w-[220px]">{r.items.slice(0, 3).map((i, k) => <div key={k} className="truncate">{i.description} — {qtyFmt(i.netWeight)} kg</div>)}</td>
                  <td className="px-3 py-2.5 text-xs tabular-nums">{r.totalPackages} pkgs<br />{qtyFmt(r.totalNetWeight)} / {qtyFmt(r.totalGrossWeight)} kg</td>
                  <td className="px-3 py-2.5 font-bold tabular-nums whitespace-nowrap">{r.currency} {r.totalValue.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</td>
                  <td className="px-3 py-2.5"><Pill s={r.status} /></td>
                  <td className="px-3 py-2.5 text-xs space-y-1">
                    <div className="flex items-center gap-2"><a className="text-[#00488F] font-semibold hover:underline inline-flex items-center gap-1" href={`/api/export-invoices/${r.id}/pdf`} target="_blank" rel="noreferrer"><Eye className="w-3.5 h-3.5" /> Invoice</a><a href={`/api/export-invoices/${r.id}/pdf?download=1`} title="Download"><Download className="w-3.5 h-3.5 text-slate-500" /></a></div>
                    <div className="flex items-center gap-2"><a className="text-[#00488F] font-semibold hover:underline inline-flex items-center gap-1" href={`/api/export-invoices/${r.id}/pdf?doc=packing`} target="_blank" rel="noreferrer"><Package className="w-3.5 h-3.5" /> Packing List</a><a href={`/api/export-invoices/${r.id}/pdf?doc=packing&download=1`} title="Download"><Download className="w-3.5 h-3.5 text-slate-500" /></a></div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex gap-1">
                      {canEdit && <button onClick={() => openEdit(r)} className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="Edit"><Pencil className="w-4 h-4" /></button>}
                      {canEdit && <button onClick={() => remove(r)} className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600" title="Delete"><Trash2 className="w-4 h-4" /></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <DocPanel
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit ${editing.invoiceNumber}` : "New Export Invoice & Packing List"}
        subtitle="Exporter details (IEC, AD code, LUT/ARN, bank) come from Company Profile."
        footer={
          <>
            {formErr && <span className="mr-auto text-sm text-rose-700">{formErr}</span>}
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} isLoading={saving}>{editing ? "Save Changes" : "Create Both Documents"}</Button>
          </>
        }
      >
        <Section title="Invoice references">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <F label="Export Invoice Date"><TI type="date" value={form.invoiceDate} onChange={(e) => set({ invoiceDate: e.target.value })} /></F>
            <F label="Packing List Date"><TI type="date" value={form.packingListDate} onChange={(e) => set({ packingListDate: e.target.value })} /></F>
            <F label="Buyer's Order No. & Date"><TI value={form.buyerOrderRef} onChange={(e) => set({ buyerOrderRef: e.target.value })} /></F>
            <F label="Proforma Invoice Ref."><TI value={form.proformaRef} onChange={(e) => set({ proformaRef: e.target.value })} /></F>
            <F label="LUT / ARN No. (blank = Company Profile)"><TI value={form.lutArn} onChange={(e) => set({ lutArn: e.target.value })} /></F>
            <F label="Other Reference"><TI value={form.otherReference} onChange={(e) => set({ otherReference: e.target.value })} /></F>
            <F label="Currency"><Sel value={form.currency} onChange={(e) => set({ currency: e.target.value })} options={["USD", "EUR", "GBP", "AED", "INR", "JPY", "AUD", "CAD", "SGD"]} /></F>
            <F label="Status"><Sel value={form.status} onChange={(e) => set({ status: e.target.value })} options={["ISSUED", "SHIPPED", "CANCELLED"]} /></F>
          </div>
        </Section>
        <Section title="Consignee & buyer">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <F label="Pick overseas customer" className="md:col-span-2"><Sel value="" onChange={(e) => pickConsignee(e.target.value)} options={[{ value: "", label: foreign.length ? "— choose to fill —" : "— no overseas customers in master —" }, ...foreign.map((c) => ({ value: c.id, label: `${c.name} (${c.country})` }))]} /></F>
            <F label="Consignee Name *" className="md:col-span-2"><TI value={form.consigneeName} onChange={(e) => set({ consigneeName: e.target.value })} /></F>
            <F label="Address" className="md:col-span-2"><TI value={form.consigneeAddress} onChange={(e) => set({ consigneeAddress: e.target.value })} /></F>
            <F label="Country"><TI value={form.consigneeCountry} onChange={(e) => set({ consigneeCountry: e.target.value })} /></F>
            <F label="Tel / Email"><TI value={form.consigneeContact} onChange={(e) => set({ consigneeContact: e.target.value })} /></F>
            <F label="Import Licence / Tax ID"><TI value={form.consigneeTaxId} onChange={(e) => set({ consigneeTaxId: e.target.value })} /></F>
            <label className="md:col-span-3 text-xs flex items-center gap-1.5 text-slate-600 pt-5"><input type="checkbox" checked={form.buyerSame} onChange={(e) => set({ buyerSame: e.target.checked })} /> Buyer (if other than consignee) is the same as consignee</label>
            {!form.buyerSame && (
              <>
                <F label="Buyer Name" className="md:col-span-2"><TI value={form.buyerName} onChange={(e) => set({ buyerName: e.target.value })} /></F>
                <F label="Buyer Country"><TI value={form.buyerCountry} onChange={(e) => set({ buyerCountry: e.target.value })} /></F>
                <F label="Buyer Tel / Email"><TI value={form.buyerContact} onChange={(e) => set({ buyerContact: e.target.value })} /></F>
                <F label="Buyer Address" className="md:col-span-4"><TI value={form.buyerAddress} onChange={(e) => set({ buyerAddress: e.target.value })} /></F>
              </>
            )}
            <F label="Manufacturer Name" className="md:col-span-2"><TI value={form.manufacturerName} onChange={(e) => set({ manufacturerName: e.target.value })} /></F>
            <F label="Manufacturer Address" className="md:col-span-2"><TI value={form.manufacturerAddress} onChange={(e) => set({ manufacturerAddress: e.target.value })} /></F>
          </div>
        </Section>
        <Section title="Shipment">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <F label="Country of Origin"><TI value={form.countryOfOrigin} onChange={(e) => set({ countryOfOrigin: e.target.value })} /></F>
            <F label="Country of Final Destination"><TI value={form.finalDestination} onChange={(e) => set({ finalDestination: e.target.value })} /></F>
            <F label="Place of Receipt by Pre-carrier"><TI value={form.placeOfReceipt} onChange={(e) => set({ placeOfReceipt: e.target.value })} /></F>
            <F label="Port of Loading"><TI value={form.portOfLoading} onChange={(e) => set({ portOfLoading: e.target.value })} /></F>
            <F label="Port of Discharge"><TI value={form.portOfDischarge} onChange={(e) => set({ portOfDischarge: e.target.value })} /></F>
            <F label="Incoterms"><Sel value={form.incoterms} onChange={(e) => set({ incoterms: e.target.value })} options={["FOB", "CIF", "CFR", "CIP", "CPT", "EXW", "FCA", "DAP", "DDP"]} /></F>
            <F label="Mode of Shipment"><Sel value={form.modeOfShipment} onChange={(e) => set({ modeOfShipment: e.target.value })} options={["Sea", "Air", "Courier", "Road"]} /></F>
            <F label="Vessel / Flight No."><TI value={form.vesselFlightNo} onChange={(e) => set({ vesselFlightNo: e.target.value })} /></F>
            <F label="Container No."><TI value={form.containerNo} onChange={(e) => set({ containerNo: e.target.value })} /></F>
            <F label="Payment Terms" className="md:col-span-2"><TI value={form.paymentTerms} onChange={(e) => set({ paymentTerms: e.target.value })} /></F>
            <F label="Marks & Nos."><TI value={form.marksAndNumbers} onChange={(e) => set({ marksAndNumbers: e.target.value })} /></F>
            <F label="No. & Kind of Packages (text)" className="md:col-span-2"><TI value={form.packagesDescription} onChange={(e) => set({ packagesDescription: e.target.value })} placeholder="e.g. 20 HDPE drums on 4 pallets" /></F>
            <F label="Freight"><TI type="number" step="any" value={form.freight} onChange={(e) => set({ freight: e.target.value })} /></F>
            <F label="Insurance"><TI type="number" step="any" value={form.insurance} onChange={(e) => set({ insurance: e.target.value })} /></F>
          </div>
        </Section>
        <Section title="Products, batches & weights">
          <datalist id="ex-products">{products.map((p) => <option key={p.id} value={p.name} />)}</datalist>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-[1250px] w-full text-xs">
              <thead className="bg-[#00488F] text-white">
                <tr>{["#", "Description of Goods", "HS Code", "Batch No.", "Mfg", "Exp / Retest", "Packing", "No. of Pkgs", "Packages (text)", "Net Wt (kg)", "Tare (kg)", "Gross (kg)", `Rate (${form.currency}/kg)`, "Amount", ""].map((h) => <th key={h} className="px-2 py-2 text-left font-semibold whitespace-nowrap">{h}</th>)}</tr>
              </thead>
              <tbody>
                {items.map((it, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="px-2 text-slate-500">{i + 1}</td>
                    <td className="px-1 py-1 w-[200px]"><input list="ex-products" className={inputCls} value={it.description} onChange={(e) => { const p = byName.get(e.target.value.toLowerCase()); setItem(i, { description: p ? p.name : e.target.value, productId: p ? p.id : null }); }} /></td>
                    <td className="px-1 py-1 w-[80px]"><input className={inputCls} value={it.hsCode} onChange={(e) => setItem(i, { hsCode: e.target.value })} /></td>
                    <td className="px-1 py-1 w-[90px]"><input className={inputCls} value={it.batchNumber} onChange={(e) => setItem(i, { batchNumber: e.target.value })} /></td>
                    <td className="px-1 py-1 w-[120px]"><input type="date" className={inputCls} value={it.mfgDate} onChange={(e) => setItem(i, { mfgDate: e.target.value })} /></td>
                    <td className="px-1 py-1 w-[120px]"><input type="date" className={inputCls} value={it.expDate} onChange={(e) => setItem(i, { expDate: e.target.value })} /></td>
                    <td className="px-1 py-1 w-[110px]"><input className={inputCls} value={it.packing} onChange={(e) => setItem(i, { packing: e.target.value })} /></td>
                    <td className="px-1 py-1 w-[64px]"><input type="number" min="0" className={inputCls} value={it.packageCount} onChange={(e) => setItem(i, { packageCount: e.target.value })} /></td>
                    <td className="px-1 py-1 w-[120px]"><input className={inputCls} value={it.packages} onChange={(e) => setItem(i, { packages: e.target.value })} placeholder="10 x 25 kg drums" /></td>
                    <td className="px-1 py-1 w-[80px]"><input type="number" min="0" step="any" className={inputCls} value={it.netWeight} onChange={(e) => setItem(i, { netWeight: e.target.value })} /></td>
                    <td className="px-1 py-1 w-[70px]"><input type="number" min="0" step="any" className={inputCls} value={it.tareWeight} onChange={(e) => setItem(i, { tareWeight: e.target.value })} /></td>
                    <td className="px-1 py-1 w-[80px]"><input type="number" min="0" step="any" className={inputCls} value={it.grossWeight} placeholder={String(n(it.netWeight) + n(it.tareWeight) || "")} onChange={(e) => setItem(i, { grossWeight: e.target.value })} /></td>
                    <td className="px-1 py-1 w-[80px]"><input type="number" min="0" step="any" className={inputCls} value={it.rate} onChange={(e) => setItem(i, { rate: e.target.value })} /></td>
                    <td className="px-2 text-right font-semibold tabular-nums">{(n(it.netWeight) * n(it.rate)).toFixed(2)}</td>
                    <td className="px-1"><button type="button" onClick={() => setItems(items.filter((_, k) => k !== i))} className="p-1 text-slate-400 hover:text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" onClick={() => setItems([...items, blankEx()])} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#00488F] hover:underline"><Plus className="w-3.5 h-3.5" /> Add line</button>
          <div className="mt-3 flex flex-wrap justify-end gap-6 text-xs text-slate-600">
            <span>Packages: <b>{totals.pkgs}</b></span>
            <span>Net: <b>{qtyFmt(totals.net)} kg</b></span>
            <span>Gross: <b>{qtyFmt(totals.gross)} kg</b></span>
            <span>FOB: <b>{form.currency} {fob.toFixed(2)}</b></span>
            <span className="text-[#00488F] font-bold">Total: {form.currency} {(fob + n(form.freight) + n(form.insurance)).toFixed(2)}</span>
          </div>
        </Section>
        <Section title="Packing list details">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <F label="Package Dimensions"><TI value={form.packageDimensions} onChange={(e) => set({ packageDimensions: e.target.value })} placeholder="e.g. 58 x 58 x 90 cm per drum" /></F>
            <F label="Total Volume"><TI value={form.totalVolume} onChange={(e) => set({ totalVolume: e.target.value })} placeholder="e.g. 4.2 CBM" /></F>
            <F label="Storage Condition"><TI value={form.storageCondition} onChange={(e) => set({ storageCondition: e.target.value })} /></F>
            <F label="Packing List Declaration (blank = Company Profile text)" className="md:col-span-3"><TA value={form.declaration} onChange={(e) => set({ declaration: e.target.value })} /></F>
          </div>
        </Section>
      </DocPanel>
    </div>
  );
}
