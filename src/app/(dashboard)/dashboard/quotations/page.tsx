"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Plus, Pencil, Trash2, Download, Eye, Search, RefreshCw, FileSpreadsheet, ArrowRightCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useCurrentUser } from "@/components/dashboard/useCurrentUser";
import {
  useLookups, DocItemsEditor, TotalsBox, DocPanel, Section, F, TI, TA, Sel, Pill, Banner,
  STATES, guessPlaceOfSupply, money, dateIn, dateOut, blankItem, toDocItems, itemsForApi, DocItem,
} from "@/components/dashboard/DocForm";

interface QuotationRow {
  id: string;
  quotationNumber: string;
  quotationDate: string;
  validUntilDate: string | null;
  status: string;
  customerId: string;
  customer: { id: string; name: string; city: string | null; country: string | null };
  enquiryRef: string | null;
  placeOfSupply: string;
  paymentTerms: string | null;
  deliveryTerms: string | null;
  modeOfTransport: string | null;
  freightTerms: string | null;
  freightAmount: number;
  remarks: string | null;
  terms: string | null;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  items: Array<Record<string, unknown> & { product?: { name: string } | null; quantity: number; unit: string }>;
  invoices: { id: string; invoiceNumber: string }[];
  proformas: { id: string; proformaNumber: string }[];
}

const STATUSES = ["DRAFT", "SENT", "ACCEPTED", "REJECTED", "EXPIRED", "INVOICED"];

const emptyForm = () => ({
  customerId: "",
  enquiryRef: "",
  validUntilDate: dateIn(new Date(Date.now() + 15 * 864e5)),
  placeOfSupply: "36-Telangana",
  paymentTerms: "100% advance against Proforma Invoice",
  deliveryTerms: "Ex-works, Hyderabad",
  modeOfTransport: "By Road",
  freightTerms: "To Pay",
  freightAmount: "" as number | string,
  remarks: "",
  terms: "",
  status: "DRAFT",
});

export default function QuotationsPage() {
  const router = useRouter();
  const { canEdit } = useCurrentUser();
  const { customers, products } = useLookups("customers,products");
  const [rows, setRows] = useState<QuotationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<QuotationRow | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [items, setItems] = useState<DocItem[]>([blankItem()]);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ status, ...(q.trim() ? { q: q.trim() } : {}) });
      const j = await fetch(`/api/quotations?${sp}`).then((r) => r.json());
      if (j.success) setRows(j.quotations);
      else setMsg({ kind: "error", text: j.error || "Could not load quotations" });
    } finally {
      setLoading(false);
    }
  }, [q, status]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const set = (patch: Partial<ReturnType<typeof emptyForm>>) => setForm((f) => ({ ...f, ...patch }));
  const customer = useMemo(() => customers.find((c) => c.id === form.customerId), [customers, form.customerId]);

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm());
    setItems([blankItem()]);
    setFormErr(null);
    setOpen(true);
  };
  const openEdit = (r: QuotationRow) => {
    setEditing(r);
    setForm({
      customerId: r.customerId,
      enquiryRef: r.enquiryRef || "",
      validUntilDate: dateIn(r.validUntilDate),
      placeOfSupply: r.placeOfSupply,
      paymentTerms: r.paymentTerms || "",
      deliveryTerms: r.deliveryTerms || "",
      modeOfTransport: r.modeOfTransport || "",
      freightTerms: r.freightTerms || "",
      freightAmount: r.freightAmount || "",
      remarks: r.remarks || "",
      terms: r.terms || "",
      status: r.status,
    });
    setItems(toDocItems(r.items));
    setFormErr(null);
    setOpen(true);
  };

  const save = async () => {
    setFormErr(null);
    if (!form.customerId) return setFormErr("Choose the customer");
    const lines = itemsForApi(items);
    if (!lines.length) return setFormErr("Add at least one product with a quantity");
    setSaving(true);
    try {
      const res = await fetch(editing ? `/api/quotations/${editing.id}` : "/api/quotations", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, items: lines }),
      });
      const j = await res.json();
      if (!res.ok) return setFormErr(j.error || "Could not save");
      setOpen(false);
      setMsg({ kind: "ok", text: editing ? `Quotation ${editing.quotationNumber} updated` : `Quotation ${j.quotation.quotationNumber} created` });
      load();
    } finally {
      setSaving(false);
    }
  };

  const setStatusOf = async (r: QuotationRow, s: string) => {
    const res = await fetch(`/api/quotations/${r.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: s }) });
    const j = await res.json();
    setMsg(res.ok ? { kind: "ok", text: `${r.quotationNumber} marked ${s.toLowerCase()}` } : { kind: "error", text: j.error });
    load();
  };

  const remove = async (r: QuotationRow) => {
    if (!confirm(`Delete quotation ${r.quotationNumber}? This cannot be undone.`)) return;
    const res = await fetch(`/api/quotations/${r.id}`, { method: "DELETE" });
    const j = await res.json();
    setMsg(res.ok ? { kind: "ok", text: `${r.quotationNumber} deleted` } : { kind: "error", text: j.error });
    load();
  };

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    rows.forEach((r) => (c[r.status] = (c[r.status] || 0) + 1));
    return c;
  }, [rows]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2"><FileText className="w-6 h-6 text-[#00488F]" /> Quotations</h1>
          <p className="text-sm text-slate-500">Product, quantity, unit price, GST and grand total. Accepted quotations become Proforma Invoices. Sent from sales@msbpharmachem.com.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/api/registers/quotations" className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100">
            <FileSpreadsheet className="w-4 h-4" /> Download Register
          </a>
          <Button variant="outline" size="sm" onClick={load}><RefreshCw className="w-3.5 h-3.5" /></Button>
          {canEdit && <Button size="sm" onClick={openNew}><Plus className="w-4 h-4" /> New Quotation</Button>}
        </div>
      </div>

      {msg && <Banner kind={msg.kind} msg={msg.text} onClose={() => setMsg(null)} />}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400" />
          <input className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-slate-300" placeholder="Search number, customer, enquiry ref" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {["ALL", ...STATUSES].map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${status === s ? "bg-[#00488F] text-white border-[#00488F]" : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"}`}>
            {s === "ALL" ? "All" : s.charAt(0) + s.slice(1).toLowerCase()}
            {s !== "ALL" && status === "ALL" && counts[s] ? ` (${counts[s]})` : ""}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={FileText} title="No quotations" description="Create a quotation for a customer enquiry." actionLabel={canEdit ? "New Quotation" : undefined} onAction={canEdit ? openNew : undefined} />
        ) : (
          <table className="w-full text-sm min-w-[1100px]">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                {["Quotation No. / Date", "Customer", "Products (Qty)", "Amount", "GST", "Grand Total", "Valid Till", "Status", "Next document", ""].map((h) => (
                  <th key={h} className="px-3 py-2.5 text-left font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const expired = r.validUntilDate && new Date(r.validUntilDate).getTime() < Date.now() && ["DRAFT", "SENT"].includes(r.status);
                return (
                  <tr key={r.id} className="border-t border-slate-100 align-top hover:bg-slate-50/60">
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-[#00488F]">{r.quotationNumber}</div>
                      <div className="text-xs text-slate-500">{dateOut(r.quotationDate)}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-slate-800">{r.customer.name}</div>
                      <div className="text-xs text-slate-500">{[r.customer.city, r.customer.country].filter(Boolean).join(", ")}{r.enquiryRef ? ` · Ref ${r.enquiryRef}` : ""}</div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-700 max-w-[260px]">
                      {r.items.slice(0, 3).map((it, k) => (
                        <div key={k} className="truncate">{String(it.description || it.product?.name || "")} — {it.quantity} {it.unit}</div>
                      ))}
                      {r.items.length > 3 && <div className="text-slate-400">+{r.items.length - 3} more</div>}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">{money(r.subtotal)}</td>
                    <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">{money(r.taxAmount)}</td>
                    <td className="px-3 py-2.5 tabular-nums font-bold whitespace-nowrap">{money(r.grandTotal)}</td>
                    <td className="px-3 py-2.5 text-xs whitespace-nowrap">{dateOut(r.validUntilDate)}{expired && <div className="text-orange-600 font-semibold">validity over</div>}</td>
                    <td className="px-3 py-2.5">
                      {canEdit ? (
                        <select value={r.status} onChange={(e) => setStatusOf(r, e.target.value)} className="text-xs rounded border border-slate-200 px-1.5 py-1 bg-white">
                          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      ) : (
                        <Pill s={r.status} />
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      {r.proformas.map((p) => <div key={p.id} className="text-emerald-700 font-semibold">{p.proformaNumber}</div>)}
                      {r.invoices.map((p) => <div key={p.id} className="text-violet-700 font-semibold">{p.invoiceNumber}</div>)}
                      {canEdit && !["REJECTED", "EXPIRED"].includes(r.status) && (
                        <button onClick={() => router.push(`/dashboard/proformas?fromQuotation=${r.id}`)} className="mt-1 inline-flex items-center gap-1 text-[#00488F] font-semibold hover:underline">
                          <ArrowRightCircle className="w-3.5 h-3.5" /> Issue Proforma
                        </button>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1">
                        <a href={`/api/quotations/${r.id}/pdf`} target="_blank" rel="noreferrer" className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="View PDF"><Eye className="w-4 h-4" /></a>
                        <a href={`/api/quotations/${r.id}/pdf?download=1`} className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="Download PDF"><Download className="w-4 h-4" /></a>
                        {canEdit && <button onClick={() => openEdit(r)} className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="Edit"><Pencil className="w-4 h-4" /></button>}
                        {canEdit && <button onClick={() => remove(r)} className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600" title="Delete"><Trash2 className="w-4 h-4" /></button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <DocPanel
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit Quotation ${editing.quotationNumber}` : "New Quotation"}
        subtitle="Number is given automatically (MSB/QTN/26-27/NNN). Prices in Rs., GST per line."
        footer={
          <>
            {formErr && <span className="mr-auto text-sm text-rose-700">{formErr}</span>}
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} isLoading={saving}>{editing ? "Save Changes" : "Create Quotation"}</Button>
          </>
        }
      >
        <Section title="Customer & reference">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <F label="Customer *" className="md:col-span-2">
              <Sel
                value={form.customerId}
                onChange={(e) => {
                  const c = customers.find((x) => x.id === e.target.value);
                  set({ customerId: e.target.value, placeOfSupply: c ? guessPlaceOfSupply(c.state, c.country) : form.placeOfSupply });
                }}
                options={[{ value: "", label: "— Select customer —" }, ...customers.map((c) => ({ value: c.id, label: `${c.name}${c.city ? ` (${c.city})` : ""}${c.isBlocked ? " — BLOCKED" : ""}` }))]}
              />
            </F>
            <F label="Buyer's Enquiry / PO No. & Date"><TI value={form.enquiryRef} onChange={(e) => set({ enquiryRef: e.target.value })} /></F>
            <F label="Valid Till"><TI type="date" value={form.validUntilDate} onChange={(e) => set({ validUntilDate: e.target.value })} /></F>
            {customer && (
              <div className={`md:col-span-4 text-xs rounded-lg px-3 py-2 ${customer.isBlocked ? "bg-rose-50 text-rose-800" : "bg-slate-50 text-slate-600"}`}>
                {customer.isBlocked ? `Blocked: ${customer.blockReason || "contact admin"}` : [customer.address, customer.city, customer.state, customer.country, customer.gstin ? `GSTIN ${customer.gstin}` : "", customer.phone, customer.email].filter(Boolean).join(" · ")}
              </div>
            )}
            <F label="Place of Supply"><Sel value={form.placeOfSupply} onChange={(e) => set({ placeOfSupply: e.target.value })} options={STATES} /></F>
            <F label="Payment Terms"><TI value={form.paymentTerms} onChange={(e) => set({ paymentTerms: e.target.value })} /></F>
            <F label="Delivery Terms"><TI value={form.deliveryTerms} onChange={(e) => set({ deliveryTerms: e.target.value })} /></F>
            <F label="Mode of Transport"><TI value={form.modeOfTransport} onChange={(e) => set({ modeOfTransport: e.target.value })} /></F>
            <F label="Freight Terms"><TI value={form.freightTerms} onChange={(e) => set({ freightTerms: e.target.value })} /></F>
            <F label="Freight / Packing Charges (Rs.)"><TI type="number" min="0" step="any" value={form.freightAmount} onChange={(e) => set({ freightAmount: e.target.value })} /></F>
            {editing && <F label="Status"><Sel value={form.status} onChange={(e) => set({ status: e.target.value })} options={STATUSES} /></F>}
          </div>
        </Section>

        <Section title="Products">
          <DocItemsEditor items={items} onChange={setItems} products={products} />
          <div className="mt-3">
            <TotalsBox items={items} placeOfSupply={form.placeOfSupply} freight={form.freightAmount} totalLabel="Total Quotation Value" />
          </div>
        </Section>

        <Section title="Remarks & terms">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <F label="Remarks (printed on the quotation)"><TA value={form.remarks} onChange={(e) => set({ remarks: e.target.value })} /></F>
            <F label="Terms & Conditions"><TA rows={4} value={form.terms} onChange={(e) => set({ terms: e.target.value })} placeholder="Leave blank to print the standard Quotation Terms from Company Profile" /></F>
          </div>
        </Section>
      </DocPanel>
    </div>
  );
}
