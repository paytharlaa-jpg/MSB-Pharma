"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FileCheck2, Plus, Pencil, Trash2, Download, Eye, Search, RefreshCw, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useCurrentUser } from "@/components/dashboard/useCurrentUser";
import {
  useLookups, DocItemsEditor, TotalsBox, DocPanel, Section, F, TI, TA, Sel, Pill, Banner,
  STATES, guessPlaceOfSupply, money, dateIn, dateOut, blankItem, toDocItems, itemsForApi, DocItem,
} from "@/components/dashboard/DocForm";

interface ProformaRow {
  id: string;
  proformaNumber: string;
  proformaDate: string;
  status: string;
  quotation: { id: string; quotationNumber: string } | null;
  buyerName: string;
  subtotal: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  grandTotal: number;
  items: Array<Record<string, unknown> & { product?: { name: string } | null; quantity: number; unit: string; description: string }>;
  [k: string]: unknown;
}

const emptyForm = () => ({
  quotationId: "",
  quotationNumber: "",
  customerId: "",
  proformaDate: dateIn(new Date()),
  buyerName: "",
  buyerAddress: "",
  buyerState: "",
  buyerGstin: "",
  buyerDrugLicence: "",
  buyerContact: "",
  consigneeSame: true,
  consigneeName: "",
  consigneeAddress: "",
  consigneeState: "",
  consigneeGstin: "",
  consigneeContact: "",
  enquiryRef: "",
  validity: "15 days from date of issue",
  placeOfSupply: "36-Telangana",
  leadTime: "",
  paymentTerms: "100% advance",
  deliveryTerms: "Ex-works, Hyderabad",
  modeOfTransport: "By Road",
  freightTerms: "To Pay",
  freightAmount: "" as number | string,
  terms: "",
});
type Form = ReturnType<typeof emptyForm>;

export default function ProformasPage() {
  const { canEdit } = useCurrentUser();
  const { customers, products } = useLookups("customers,products");
  const [rows, setRows] = useState<ProformaRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ProformaRow | null>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [items, setItems] = useState<DocItem[]>([blankItem()]);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const j = await fetch(`/api/proformas${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`).then((r) => r.json());
      if (j.success) setRows(j.proformas);
      else setMsg({ kind: "error", text: j.error || "Could not load" });
    } finally {
      setLoading(false);
    }
  }, [q]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  // Opened from a quotation: ?fromQuotation=<id>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("fromQuotation");
    if (!id) return;
    fetch(`/api/proformas?fromQuotation=${id}`)
      .then((r) => r.json())
      .then((j) => {
        if (!j.success) return setMsg({ kind: "error", text: j.error });
        const d = j.draft;
        setEditing(null);
        setForm({ ...emptyForm(), ...d, freightAmount: d.freightAmount || "" });
        setItems(toDocItems(d.items));
        setFormErr(null);
        setOpen(true);
        window.history.replaceState(null, "", "/dashboard/proformas");
      });
  }, []);

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  const pickCustomer = (id: string) => {
    const c = customers.find((x) => x.id === id);
    if (!c) return set({ customerId: "" });
    set({
      customerId: c.id,
      buyerName: c.name,
      buyerAddress: [c.address, c.city, c.country && c.country !== "India" ? c.country : ""].filter(Boolean).join(", "),
      buyerState: c.state || "",
      buyerGstin: c.gstin || "",
      buyerContact: [c.contactPerson, c.phone, c.email].filter(Boolean).join(" / "),
      placeOfSupply: guessPlaceOfSupply(c.state, c.country),
    });
  };

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm());
    setItems([blankItem()]);
    setFormErr(null);
    setOpen(true);
  };
  const openEdit = async (r: ProformaRow) => {
    const j = await fetch(`/api/proformas/${r.id}`).then((x) => x.json());
    if (!j.success) return setMsg({ kind: "error", text: j.error });
    const p = j.proforma;
    const f = emptyForm();
    (Object.keys(f) as (keyof Form)[]).forEach((k) => {
      if (p[k] !== undefined && p[k] !== null) (f as Record<string, unknown>)[k] = p[k];
    });
    f.proformaDate = dateIn(p.proformaDate);
    f.quotationNumber = p.quotation?.quotationNumber || "";
    f.freightAmount = p.freightAmount || "";
    setEditing(r);
    setForm(f);
    setItems(toDocItems(p.items));
    setFormErr(null);
    setOpen(true);
  };

  const save = async () => {
    setFormErr(null);
    if (!form.buyerName.trim()) return setFormErr("Enter the buyer name");
    const lines = itemsForApi(items);
    if (!lines.length) return setFormErr("Add at least one product with a quantity");
    setSaving(true);
    try {
      const res = await fetch(editing ? `/api/proformas/${editing.id}` : "/api/proformas", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, items: lines }),
      });
      const j = await res.json();
      if (!res.ok) return setFormErr(j.error || "Could not save");
      setOpen(false);
      setMsg({ kind: "ok", text: editing ? `${editing.proformaNumber} updated` : `Proforma ${j.proforma.proformaNumber} issued` });
      load();
    } finally {
      setSaving(false);
    }
  };

  const setStatusOf = async (r: ProformaRow, s: string) => {
    const res = await fetch(`/api/proformas/${r.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: s }) });
    if (!res.ok) setMsg({ kind: "error", text: (await res.json()).error });
    load();
  };
  const remove = async (r: ProformaRow) => {
    if (!confirm(`Delete proforma ${r.proformaNumber}? This cannot be undone.`)) return;
    const res = await fetch(`/api/proformas/${r.id}`, { method: "DELETE" });
    setMsg(res.ok ? { kind: "ok", text: `${r.proformaNumber} deleted` } : { kind: "error", text: (await res.json()).error });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2"><FileCheck2 className="w-6 h-6 text-[#00488F]" /> Proforma Invoices</h1>
          <p className="text-sm text-slate-500">Domestic proforma (not a tax invoice) in the client format. Issue one from an accepted quotation or start fresh.</p>
        </div>
        <div className="flex gap-2">
          <a href="/api/registers/proformas" className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100">
            <FileSpreadsheet className="w-4 h-4" /> Download Register
          </a>
          <Button variant="outline" size="sm" onClick={load}><RefreshCw className="w-3.5 h-3.5" /></Button>
          {canEdit && <Button size="sm" onClick={openNew}><Plus className="w-4 h-4" /> New Proforma</Button>}
        </div>
      </div>
      {msg && <Banner kind={msg.kind} msg={msg.text} onClose={() => setMsg(null)} />}
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400" />
        <input className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-slate-300" placeholder="Search number, buyer, reference" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={FileCheck2} title="No proforma invoices" description="Use “Issue Proforma” on an accepted quotation, or create one here." />
        ) : (
          <table className="w-full text-sm min-w-[1000px]">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>{["Proforma No. / Date", "Buyer", "Products (Qty)", "Taxable", "GST", "Total", "Quotation", "Status", ""].map((h) => <th key={h} className="px-3 py-2.5 text-left font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-slate-100 align-top hover:bg-slate-50/60">
                  <td className="px-3 py-2.5"><div className="font-semibold text-[#00488F]">{r.proformaNumber}</div><div className="text-xs text-slate-500">{dateOut(r.proformaDate)}</div></td>
                  <td className="px-3 py-2.5 font-medium text-slate-800">{r.buyerName}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-700 max-w-[260px]">
                    {r.items.slice(0, 3).map((it, k) => <div key={k} className="truncate">{it.description} — {it.quantity} {it.unit}</div>)}
                    {r.items.length > 3 && <div className="text-slate-400">+{r.items.length - 3} more</div>}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">{money(r.subtotal)}</td>
                  <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">{money(r.cgstAmount + r.sgstAmount + r.igstAmount)}</td>
                  <td className="px-3 py-2.5 tabular-nums font-bold whitespace-nowrap">{money(r.grandTotal)}</td>
                  <td className="px-3 py-2.5 text-xs">{r.quotation?.quotationNumber || "—"}</td>
                  <td className="px-3 py-2.5">
                    {canEdit ? (
                      <select value={r.status} onChange={(e) => setStatusOf(r, e.target.value)} className="text-xs rounded border border-slate-200 px-1.5 py-1 bg-white">
                        {["ISSUED", "CONFIRMED", "CANCELLED"].map((s) => <option key={s}>{s}</option>)}
                      </select>
                    ) : <Pill s={r.status} />}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-1">
                      <a href={`/api/proformas/${r.id}/pdf`} target="_blank" rel="noreferrer" className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="View PDF"><Eye className="w-4 h-4" /></a>
                      <a href={`/api/proformas/${r.id}/pdf?download=1`} className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="Download PDF"><Download className="w-4 h-4" /></a>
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
        title={editing ? `Edit ${editing.proformaNumber}` : form.quotationNumber ? `Proforma Invoice from ${form.quotationNumber}` : "New Proforma Invoice"}
        subtitle="Number is given automatically (MSB/PI/2026-27/NNN)."
        footer={
          <>
            {formErr && <span className="mr-auto text-sm text-rose-700">{formErr}</span>}
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} isLoading={saving}>{editing ? "Save Changes" : "Issue Proforma"}</Button>
          </>
        }
      >
        <Section title="Buyer (bill to)">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <F label="Pick from customer master" className="md:col-span-2">
              <Sel value={form.customerId} onChange={(e) => pickCustomer(e.target.value)} options={[{ value: "", label: "— optional —" }, ...customers.map((c) => ({ value: c.id, label: c.name }))]} />
            </F>
            <F label="Proforma Date"><TI type="date" value={form.proformaDate} onChange={(e) => set({ proformaDate: e.target.value })} /></F>
            <F label="Place of Supply"><Sel value={form.placeOfSupply} onChange={(e) => set({ placeOfSupply: e.target.value })} options={STATES} /></F>
            <F label="Buyer Name *" className="md:col-span-2"><TI value={form.buyerName} onChange={(e) => set({ buyerName: e.target.value })} /></F>
            <F label="State & Code"><TI value={form.buyerState} onChange={(e) => set({ buyerState: e.target.value })} /></F>
            <F label="GSTIN"><TI value={form.buyerGstin} onChange={(e) => set({ buyerGstin: e.target.value })} /></F>
            <F label="Address" className="md:col-span-2"><TI value={form.buyerAddress} onChange={(e) => set({ buyerAddress: e.target.value })} /></F>
            <F label="Drug Licence No."><TI value={form.buyerDrugLicence} onChange={(e) => set({ buyerDrugLicence: e.target.value })} /></F>
            <F label="Contact / Tel / Email"><TI value={form.buyerContact} onChange={(e) => set({ buyerContact: e.target.value })} /></F>
          </div>
        </Section>
        <Section
          title="Consignee (ship to)"
          right={
            <label className="text-xs flex items-center gap-1.5 text-slate-600">
              <input type="checkbox" checked={form.consigneeSame} onChange={(e) => set({ consigneeSame: e.target.checked })} /> Same as buyer
            </label>
          }
        >
          {form.consigneeSame ? (
            <p className="text-xs text-slate-500">Goods will be shipped to the buyer address.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <F label="Consignee Name" className="md:col-span-2"><TI value={form.consigneeName} onChange={(e) => set({ consigneeName: e.target.value })} /></F>
              <F label="State & Code"><TI value={form.consigneeState} onChange={(e) => set({ consigneeState: e.target.value })} /></F>
              <F label="GSTIN"><TI value={form.consigneeGstin} onChange={(e) => set({ consigneeGstin: e.target.value })} /></F>
              <F label="Delivery Address" className="md:col-span-3"><TI value={form.consigneeAddress} onChange={(e) => set({ consigneeAddress: e.target.value })} /></F>
              <F label="Contact at Delivery Point"><TI value={form.consigneeContact} onChange={(e) => set({ consigneeContact: e.target.value })} /></F>
            </div>
          )}
        </Section>
        <Section title="Order terms">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <F label="Buyer's Enquiry / PO No. & Date"><TI value={form.enquiryRef} onChange={(e) => set({ enquiryRef: e.target.value })} /></F>
            <F label="Validity of Offer"><TI value={form.validity} onChange={(e) => set({ validity: e.target.value })} /></F>
            <F label="Estimated Dispatch / Lead Time"><TI value={form.leadTime} onChange={(e) => set({ leadTime: e.target.value })} placeholder="e.g. 7–10 days from advance" /></F>
            <F label="Payment Terms"><TI value={form.paymentTerms} onChange={(e) => set({ paymentTerms: e.target.value })} /></F>
            <F label="Delivery Terms"><TI value={form.deliveryTerms} onChange={(e) => set({ deliveryTerms: e.target.value })} /></F>
            <F label="Mode of Transport"><TI value={form.modeOfTransport} onChange={(e) => set({ modeOfTransport: e.target.value })} /></F>
            <F label="Freight Terms"><TI value={form.freightTerms} onChange={(e) => set({ freightTerms: e.target.value })} /></F>
            <F label="Freight / Packing Charges (Rs.)"><TI type="number" min="0" step="any" value={form.freightAmount} onChange={(e) => set({ freightAmount: e.target.value })} /></F>
          </div>
        </Section>
        <Section title="Products">
          <DocItemsEditor items={items} onChange={setItems} products={products} />
          <div className="mt-3"><TotalsBox items={items} placeOfSupply={form.placeOfSupply} freight={form.freightAmount} totalLabel="Total Proforma Value" /></div>
        </Section>
        <Section title="Terms & conditions">
          <TA rows={4} value={form.terms} onChange={(e) => set({ terms: e.target.value })} placeholder="Leave blank to print the standard Proforma Terms from Company Profile" />
        </Section>
      </DocPanel>
    </div>
  );
}
