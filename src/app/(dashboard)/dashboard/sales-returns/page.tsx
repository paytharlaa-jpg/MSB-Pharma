"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Undo2, Plus, Pencil, Trash2, Download, Eye, Search, RefreshCw, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useCurrentUser } from "@/components/dashboard/useCurrentUser";
import { useLookups, DocPanel, Section, F, TI, TA, Sel, Banner, inputCls, STATES, guessPlaceOfSupply, money, qtyFmt, dateIn, dateOut } from "@/components/dashboard/DocForm";
import { RETURN_REASONS, QC_DISPOSITIONS, RESOLUTIONS } from "@/lib/doc-constants";

interface RItem { productId: string | null; description: string; hsnCode: string; batchNumber: string; quantity: number | string; unit: string; rate: number | string; gstRate: number | string; condition: string }
const blankR = (): RItem => ({ productId: null, description: "", hsnCode: "", batchNumber: "", quantity: "", unit: "KG", rate: "", gstRate: 18, condition: "GOOD" });

interface RRow {
  id: string;
  returnNumber: string;
  returnDate: string;
  customerName: string;
  originalInvoiceRef: string | null;
  invoice: { invoiceNumber: string } | null;
  qcDisposition: string | null;
  resolution: string | null;
  creditNoteRef: string | null;
  totalAmount: number;
  items: Array<Record<string, unknown> & { description: string; quantity: number; unit: string }>;
  [k: string]: unknown;
}
interface InvOption { id: string; invoiceNumber: string; customerName: string; invoiceDate: string }

const emptyForm = () => ({
  returnDate: dateIn(new Date()),
  invoiceId: "",
  originalInvoiceRef: "",
  customerName: "",
  customerAddress: "",
  customerState: "",
  placeOfSupply: "36-Telangana",
  customerGstin: "",
  customerDrugLicence: "",
  customerContact: "",
  customerPoRef: "",
  authorisationRef: "",
  transportRef: "",
  ewayBillNumber: "",
  dateReceived: dateIn(new Date()),
  verifiedBy: "",
  packagesCondition: "Intact, seals unbroken",
  returnType: "PARTIAL",
  reasons: [] as string[],
  reasonDetails: "",
  qcDisposition: "",
  qcRemarks: "",
  resolution: "",
  creditNoteRef: "",
  remarks: "",
  roundOff: "" as number | string,
});
type Form = ReturnType<typeof emptyForm>;
const n = (v: unknown) => Number(v) || 0;
const label = (list: { key: string; label: string }[], k: string | null) => list.find((x) => x.key === k)?.label || "—";

export default function SalesReturnsPage() {
  const { canEdit } = useCurrentUser();
  const { customers, products } = useLookups("customers,products");
  const [rows, setRows] = useState<RRow[]>([]);
  const [invoices, setInvoices] = useState<InvOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RRow | null>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [items, setItems] = useState<RItem[]>([blankR()]);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const byName = useMemo(() => new Map(products.map((p) => [p.name.toLowerCase(), p])), [products]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const j = await fetch(`/api/sales-returns${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`).then((r) => r.json());
      if (j.success) setRows(j.salesReturns);
      else setMsg({ kind: "error", text: j.error || "Could not load" });
    } finally {
      setLoading(false);
    }
  }, [q]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => {
    fetch("/api/invoices")
      .then((r) => r.json())
      .then((j) => j.success && setInvoices(j.invoices))
      .catch(() => {});
  }, []);

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const setItem = (i: number, patch: Partial<RItem>) => setItems((l) => l.map((it, k) => (k === i ? { ...it, ...patch } : it)));

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm());
    setItems([blankR()]);
    setFormErr(null);
    setOpen(true);
  };
  const openEdit = (r: RRow) => {
    const f = emptyForm();
    (Object.keys(f) as (keyof Form)[]).forEach((k) => {
      const v = r[k];
      if (v !== undefined && v !== null) (f as Record<string, unknown>)[k] = v;
    });
    f.returnDate = dateIn(r.returnDate);
    f.dateReceived = dateIn(r.dateReceived as string);
    try {
      f.reasons = JSON.parse((r.reasons as string) || "[]");
    } catch {
      f.reasons = [];
    }
    f.roundOff = (r.roundOff as number) || "";
    setEditing(r);
    setForm(f);
    setItems(r.items.map((i) => ({ productId: (i.productId as string) || null, description: i.description, hsnCode: (i.hsnCode as string) || "", batchNumber: (i.batchNumber as string) || "", quantity: i.quantity, unit: i.unit, rate: (i.rate as number) || "", gstRate: (i.gstRate as number) ?? 18, condition: (i.condition as string) || "GOOD" })));
    setFormErr(null);
    setOpen(true);
  };

  const fromInvoice = async (id: string) => {
    if (!id) return set({ invoiceId: "" });
    const j = await fetch(`/api/sales-returns?fromInvoice=${id}`).then((r) => r.json());
    if (!j.success) return setFormErr(j.error);
    const d = j.draft;
    setForm((f) => ({ ...f, ...d }));
    setItems(d.items.map((i: RItem) => ({ ...blankR(), ...i })));
  };
  const pickCustomer = (id: string) => {
    const c = customers.find((x) => x.id === id);
    if (!c) return;
    set({
      customerName: c.name,
      customerAddress: [c.address, c.city].filter(Boolean).join(", "),
      customerState: c.state || "",
      customerGstin: c.gstin || "",
      customerContact: [c.contactPerson, c.phone, c.email].filter(Boolean).join(" / "),
      placeOfSupply: guessPlaceOfSupply(c.state, c.country),
    });
  };

  const taxable = items.reduce((a, i) => a + n(i.quantity) * n(i.rate), 0);
  const gst = items.reduce((a, i) => a + (n(i.quantity) * n(i.rate) * n(i.gstRate)) / 100, 0);

  const save = async () => {
    setFormErr(null);
    if (!form.customerName.trim()) return setFormErr("Enter the customer");
    const lines = items.filter((i) => i.description.trim() && n(i.quantity) > 0);
    if (!lines.length) return setFormErr("Add at least one returned product with quantity");
    setSaving(true);
    try {
      const res = await fetch(editing ? `/api/sales-returns/${editing.id}` : "/api/sales-returns", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, items: lines }),
      });
      const j = await res.json();
      if (!res.ok) return setFormErr(j.error || "Could not save");
      setOpen(false);
      setMsg({ kind: "ok", text: editing ? `${editing.returnNumber} updated` : `Sales return ${j.salesReturn.returnNumber} recorded` });
      load();
    } finally {
      setSaving(false);
    }
  };
  const remove = async (r: RRow) => {
    if (!confirm(`Delete sales return ${r.returnNumber}? Any restocked quantity is taken out of stock again.`)) return;
    const res = await fetch(`/api/sales-returns/${r.id}`, { method: "DELETE" });
    setMsg(res.ok ? { kind: "ok", text: `${r.returnNumber} deleted` } : { kind: "error", text: (await res.json()).error });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2"><Undo2 className="w-6 h-6 text-[#00488F]" /> Sales Returns (Domestic)</h1>
          <p className="text-sm text-slate-500">Return note in the client format (MSB/SR/2026-27/NNN). “Accept &amp; restock” puts the goods back into stock.</p>
        </div>
        <div className="flex gap-2">
          <a href="/api/registers/sales-returns" className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"><FileSpreadsheet className="w-4 h-4" /> Returns Register</a>
          <Button variant="outline" size="sm" onClick={load}><RefreshCw className="w-3.5 h-3.5" /></Button>
          {canEdit && <Button size="sm" onClick={openNew}><Plus className="w-4 h-4" /> New Sales Return</Button>}
        </div>
      </div>
      {msg && <Banner kind={msg.kind} msg={msg.text} onClose={() => setMsg(null)} />}
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400" />
        <input className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-slate-300" placeholder="Search return no., customer, invoice" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={Undo2} title="No sales returns" description="Record goods returned by a customer against a tax invoice." />
        ) : (
          <table className="w-full text-sm min-w-[1000px]">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>{["Return No. / Date", "Customer", "Against Invoice", "Products (Qty)", "Value", "QC Disposition", "Resolution", ""].map((h) => <th key={h} className="px-3 py-2.5 text-left font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-slate-100 align-top hover:bg-slate-50/60">
                  <td className="px-3 py-2.5"><div className="font-semibold text-[#00488F]">{r.returnNumber}</div><div className="text-xs text-slate-500">{dateOut(r.returnDate)}</div></td>
                  <td className="px-3 py-2.5 font-medium">{r.customerName}</td>
                  <td className="px-3 py-2.5 text-xs">{r.invoice?.invoiceNumber || r.originalInvoiceRef || "—"}</td>
                  <td className="px-3 py-2.5 text-xs max-w-[240px]">{r.items.slice(0, 3).map((i, k) => <div key={k} className="truncate">{i.description} — {qtyFmt(i.quantity)} {i.unit}</div>)}</td>
                  <td className="px-3 py-2.5 font-bold tabular-nums whitespace-nowrap">{money(r.totalAmount)}</td>
                  <td className={`px-3 py-2.5 text-xs font-semibold ${r.qcDisposition === "ACCEPT_RESTOCK" ? "text-emerald-700" : "text-slate-600"}`}>{label(QC_DISPOSITIONS, r.qcDisposition)}</td>
                  <td className="px-3 py-2.5 text-xs">{label(RESOLUTIONS, r.resolution)}{r.creditNoteRef ? <div className="text-slate-500">{r.creditNoteRef}</div> : null}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex gap-1">
                      <a href={`/api/sales-returns/${r.id}/pdf`} target="_blank" rel="noreferrer" className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="View PDF"><Eye className="w-4 h-4" /></a>
                      <a href={`/api/sales-returns/${r.id}/pdf?download=1`} className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="Download PDF"><Download className="w-4 h-4" /></a>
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
        title={editing ? `Edit ${editing.returnNumber}` : "New Sales Return"}
        subtitle="Pick the original tax invoice to fill customer and products automatically."
        footer={
          <>
            {formErr && <span className="mr-auto text-sm text-rose-700">{formErr}</span>}
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} isLoading={saving}>{editing ? "Save Changes" : "Record Return"}</Button>
          </>
        }
      >
        <Section title="Customer & original invoice">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <F label="Against Tax Invoice" className="md:col-span-2">
              <Sel value={form.invoiceId} onChange={(e) => fromInvoice(e.target.value)} options={[{ value: "", label: "— choose to fill from invoice —" }, ...invoices.map((i) => ({ value: i.id, label: `${i.invoiceNumber} — ${i.customerName}` }))]} />
            </F>
            <F label="Return Date"><TI type="date" value={form.returnDate} onChange={(e) => set({ returnDate: e.target.value })} /></F>
            <F label="Return Type"><Sel value={form.returnType} onChange={(e) => set({ returnType: e.target.value })} options={[{ value: "PARTIAL", label: "Partial" }, { value: "FULL", label: "Full" }]} /></F>
            <F label="Or pick customer" className="md:col-span-2"><Sel value="" onChange={(e) => pickCustomer(e.target.value)} options={[{ value: "", label: "— optional —" }, ...customers.map((c) => ({ value: c.id, label: c.name }))]} /></F>
            <F label="Original Invoice No. & Date"><TI value={form.originalInvoiceRef} onChange={(e) => set({ originalInvoiceRef: e.target.value })} /></F>
            <F label="Customer PO Ref."><TI value={form.customerPoRef} onChange={(e) => set({ customerPoRef: e.target.value })} /></F>
            <F label="Customer Name *" className="md:col-span-2"><TI value={form.customerName} onChange={(e) => set({ customerName: e.target.value })} /></F>
            <F label="GSTIN"><TI value={form.customerGstin} onChange={(e) => set({ customerGstin: e.target.value })} /></F>
            <F label="Drug Licence No."><TI value={form.customerDrugLicence} onChange={(e) => set({ customerDrugLicence: e.target.value })} /></F>
            <F label="Address" className="md:col-span-2"><TI value={form.customerAddress} onChange={(e) => set({ customerAddress: e.target.value })} /></F>
            <F label="Place of Supply"><Sel value={form.placeOfSupply} onChange={(e) => set({ placeOfSupply: e.target.value })} options={STATES} /></F>
            <F label="Contact"><TI value={form.customerContact} onChange={(e) => set({ customerContact: e.target.value })} /></F>
          </div>
        </Section>
        <Section title="Receipt of returned goods">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <F label="Return Authorisation Ref."><TI value={form.authorisationRef} onChange={(e) => set({ authorisationRef: e.target.value })} /></F>
            <F label="Transporter / LR"><TI value={form.transportRef} onChange={(e) => set({ transportRef: e.target.value })} /></F>
            <F label="E-Way Bill No."><TI value={form.ewayBillNumber} onChange={(e) => set({ ewayBillNumber: e.target.value })} /></F>
            <F label="Date Received"><TI type="date" value={form.dateReceived} onChange={(e) => set({ dateReceived: e.target.value })} /></F>
            <F label="Verified By"><TI value={form.verifiedBy} onChange={(e) => set({ verifiedBy: e.target.value })} /></F>
            <F label="Condition of Packages" className="md:col-span-3"><TI value={form.packagesCondition} onChange={(e) => set({ packagesCondition: e.target.value })} /></F>
          </div>
        </Section>
        <Section title="Returned products">
          <datalist id="sr-products">{products.map((p) => <option key={p.id} value={p.name} />)}</datalist>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-[950px] w-full text-xs">
              <thead className="bg-[#00488F] text-white"><tr>{["#", "Description", "HSN", "Batch No.", "Qty", "Unit", "Rate (Rs.)", "Taxable", "GST %", "Condition", ""].map((h) => <th key={h} className="px-2 py-2 text-left font-semibold">{h}</th>)}</tr></thead>
              <tbody>
                {items.map((it, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="px-2 text-slate-500">{i + 1}</td>
                    <td className="px-1 py-1 w-[220px]"><input list="sr-products" className={inputCls} value={it.description} onChange={(e) => { const p = byName.get(e.target.value.toLowerCase()); setItem(i, { description: p ? p.name : e.target.value, productId: p ? p.id : null }); }} /></td>
                    <td className="px-1 py-1 w-[80px]"><input className={inputCls} value={it.hsnCode} onChange={(e) => setItem(i, { hsnCode: e.target.value })} /></td>
                    <td className="px-1 py-1 w-[100px]"><input className={inputCls} value={it.batchNumber} onChange={(e) => setItem(i, { batchNumber: e.target.value })} /></td>
                    <td className="px-1 py-1 w-[80px]"><input type="number" min="0" step="any" className={inputCls} value={it.quantity} onChange={(e) => setItem(i, { quantity: e.target.value })} /></td>
                    <td className="px-1 py-1 w-[64px]"><input className={inputCls} value={it.unit} onChange={(e) => setItem(i, { unit: e.target.value })} /></td>
                    <td className="px-1 py-1 w-[90px]"><input type="number" min="0" step="any" className={inputCls} value={it.rate} onChange={(e) => setItem(i, { rate: e.target.value })} /></td>
                    <td className="px-2 text-right tabular-nums">{(n(it.quantity) * n(it.rate)).toFixed(2)}</td>
                    <td className="px-1 py-1 w-[70px]"><select className={inputCls} value={String(it.gstRate)} onChange={(e) => setItem(i, { gstRate: e.target.value })}>{["0", "5", "12", "18", "28"].map((g) => <option key={g} value={g}>{g}%</option>)}</select></td>
                    <td className="px-1 py-1 w-[100px]"><select className={inputCls} value={it.condition} onChange={(e) => setItem(i, { condition: e.target.value })}>{["GOOD", "DAMAGED", "EXPIRED", "LEAKING", "OTHER"].map((c) => <option key={c}>{c}</option>)}</select></td>
                    <td className="px-1"><button type="button" onClick={() => setItems(items.filter((_, k) => k !== i))} className="p-1 text-slate-400 hover:text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" onClick={() => setItems([...items, blankR()])} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#00488F] hover:underline"><Plus className="w-3.5 h-3.5" /> Add line</button>
          <div className="mt-3 flex flex-wrap justify-end gap-6 text-xs text-slate-600">
            <span>Taxable: <b>{money(taxable)}</b></span>
            <span>GST: <b>{money(gst)}</b></span>
            <label className="flex items-center gap-1">Round off <input type="number" step="any" className="w-20 rounded border border-slate-300 px-1.5 py-0.5" value={form.roundOff} onChange={(e) => set({ roundOff: e.target.value })} /></label>
            <span className="text-[#00488F] font-bold">Return Value: {money(taxable + gst + n(form.roundOff))}</span>
          </div>
        </Section>
        <Section title="Reason, QC & resolution">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-4 flex flex-wrap gap-3">
              {RETURN_REASONS.map((r) => (
                <label key={r.key} className="text-xs flex items-center gap-1.5 text-slate-700">
                  <input type="checkbox" checked={form.reasons.includes(r.key)} onChange={(e) => set({ reasons: e.target.checked ? [...form.reasons, r.key] : form.reasons.filter((x) => x !== r.key) })} /> {r.label}
                </label>
              ))}
            </div>
            <F label="Reason details" className="md:col-span-4"><TA rows={2} value={form.reasonDetails} onChange={(e) => set({ reasonDetails: e.target.value })} /></F>
            <F label="QC Disposition"><Sel value={form.qcDisposition} onChange={(e) => set({ qcDisposition: e.target.value })} options={[{ value: "", label: "— pending QC —" }, ...QC_DISPOSITIONS.map((x) => ({ value: x.key, label: x.label }))]} /></F>
            <F label="QC Remarks" className="md:col-span-3"><TI value={form.qcRemarks} onChange={(e) => set({ qcRemarks: e.target.value })} /></F>
            <F label="Resolution"><Sel value={form.resolution} onChange={(e) => set({ resolution: e.target.value })} options={[{ value: "", label: "— pending —" }, ...RESOLUTIONS.map((x) => ({ value: x.key, label: x.label }))]} /></F>
            <F label="Credit Note / Ref."><TI value={form.creditNoteRef} onChange={(e) => set({ creditNoteRef: e.target.value })} /></F>
            <F label="Remarks" className="md:col-span-2"><TI value={form.remarks} onChange={(e) => set({ remarks: e.target.value })} /></F>
            {form.qcDisposition === "ACCEPT_RESTOCK" && <p className="md:col-span-4 text-xs text-emerald-700">These quantities will be added back to stock (by batch).</p>}
          </div>
        </Section>
      </DocPanel>
    </div>
  );
}
