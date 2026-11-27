"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ShoppingCart, Plus, Pencil, Trash2, Download, Eye, Search, RefreshCw, FileSpreadsheet, Wallet, ClipboardCheck, PackageSearch } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { useCurrentUser } from "@/components/dashboard/useCurrentUser";
import {
  useLookups, DocItemsEditor, TotalsBox, DocPanel, Section, F, TI, TA, Sel, Pill, Banner,
  STATES, guessPlaceOfSupply, money, qtyFmt, dateIn, dateOut, blankItem, toDocItems, itemsForApi, DocItem,
} from "@/components/dashboard/DocForm";

interface MatchLine { itemId: string; description: string; unit: string; ordered: number; received: number; rejected: number; balance: number; orderedValue: number; receivedValue: number; grns: string[]; remarks: string; status: string }
interface PORow {
  id: string;
  poNumber: string;
  orderDate: string;
  status: string;
  supplierId: string;
  supplier: { id: string; name: string; city: string | null; state: string | null; country: string | null };
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  paymentDueDate: string | null;
  paymentStatus: string;
  items: Array<Record<string, unknown> & { product?: { name: string } | null; quantity: number; unit: string; description: string }>;
  payments: { id: string; amount: number; paymentDate: string; paymentMethod: string; referenceNumber: string | null; notes: string | null }[];
  goodsReceiptNotes: { id: string; grnNumber: string; receiptDate: string; remarks: string | null }[];
  grnMatch: { lines: MatchLine[]; overall: string; orderedQty: number; receivedQty: number; orderedValue: number; receivedValue: number; grnRemarks: string };
  [k: string]: unknown;
}
interface ReqRow { productId: string; name: string; sku: string; casNumber: string | null; unit: string; acceptedQty: number; closingStock: number; openPoQty: number; requiredQty: number; quotations: string; customers: string; openPos: string }

const STATUSES = ["DRAFT", "ISSUED", "PARTIALLY_RECEIVED", "COMPLETED", "CANCELLED"];

const emptyForm = () => ({
  supplierId: "",
  orderDate: dateIn(new Date()),
  supplierQuotationRef: "",
  quotationValidTill: "",
  requiredDeliveryDate: "",
  customerOrderRef: "",
  placeOfSupply: "36-Telangana",
  reverseCharge: "No",
  deliverToAddress: "",
  deliveryState: "36-Telangana",
  deliveryContact: "",
  paymentTerms: "30 days from receipt of material & invoice",
  deliveryTerms: "Door delivery, Hyderabad",
  modeOfTransport: "By Road",
  freightTerms: "Paid by supplier",
  freightAmount: "" as number | string,
  roundOff: "" as number | string,
  paymentDueDate: "",
  terms: "",
  notes: "",
  status: "ISSUED",
});
type Form = ReturnType<typeof emptyForm>;

export default function PurchasingPage() {
  const { canEdit } = useCurrentUser();
  const { suppliers, products } = useLookups("suppliers,products");
  const [rows, setRows] = useState<PORow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PORow | null>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [items, setItems] = useState<DocItem[]>([blankItem()]);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const [payPo, setPayPo] = useState<PORow | null>(null);
  const [matchPo, setMatchPo] = useState<PORow | null>(null);
  const [reqOpen, setReqOpen] = useState(false);
  const [req, setReq] = useState<ReqRow[] | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ status, ...(q.trim() ? { q: q.trim() } : {}) });
      const j = await fetch(`/api/purchasing?${sp}`).then((r) => r.json());
      if (j.success) setRows(j.purchaseOrders);
      else setMsg({ kind: "error", text: j.error || "Could not load" });
    } finally {
      setLoading(false);
    }
  }, [q, status]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const supplier = useMemo(() => suppliers.find((s) => s.id === form.supplierId), [suppliers, form.supplierId]);

  const openNew = (prefill?: DocItem[]) => {
    setEditing(null);
    setForm(emptyForm());
    setItems(prefill?.length ? prefill : [blankItem()]);
    setFormErr(null);
    setOpen(true);
  };
  const openEdit = (r: PORow) => {
    const f = emptyForm();
    (Object.keys(f) as (keyof Form)[]).forEach((k) => {
      const v = r[k];
      if (v !== undefined && v !== null) (f as Record<string, unknown>)[k] = v;
    });
    f.orderDate = dateIn(r.orderDate);
    f.quotationValidTill = dateIn(r.quotationValidTill as string);
    f.requiredDeliveryDate = dateIn((r.requiredDeliveryDate || r.expectedDeliveryDate) as string);
    f.paymentDueDate = dateIn(r.paymentDueDate);
    f.freightAmount = (r.freightAmount as number) || "";
    f.roundOff = (r.roundOff as number) || "";
    setEditing(r);
    setForm(f);
    setItems(toDocItems(r.items));
    setFormErr(null);
    setOpen(true);
  };

  const save = async () => {
    setFormErr(null);
    if (!form.supplierId) return setFormErr("Choose the supplier");
    const lines = itemsForApi(items);
    if (!lines.length) return setFormErr("Add at least one material with a quantity");
    setSaving(true);
    try {
      const res = await fetch(editing ? `/api/purchasing/${editing.id}` : "/api/purchasing", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, items: lines }),
      });
      const j = await res.json();
      if (!res.ok) return setFormErr(j.error || "Could not save");
      setOpen(false);
      setMsg({ kind: "ok", text: editing ? `${editing.poNumber} updated` : `Purchase order ${j.purchaseOrder.poNumber} created` });
      load();
    } finally {
      setSaving(false);
    }
  };

  const setStatusOf = async (r: PORow, s: string) => {
    const res = await fetch(`/api/purchasing/${r.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: s }) });
    if (!res.ok) setMsg({ kind: "error", text: (await res.json()).error });
    load();
  };
  const remove = async (r: PORow) => {
    if (!confirm(`Delete purchase order ${r.poNumber}? This cannot be undone.`)) return;
    const res = await fetch(`/api/purchasing/${r.id}`, { method: "DELETE" });
    setMsg(res.ok ? { kind: "ok", text: `${r.poNumber} deleted` } : { kind: "error", text: (await res.json()).error });
    load();
  };

  const showRequirement = async () => {
    setReqOpen(true);
    setReq(null);
    const j = await fetch("/api/inventory/requirement").then((r) => r.json());
    setReq(j.rows || []);
  };
  const poFromRequirement = (list: ReqRow[]) => {
    const prods = new Map(products.map((p) => [p.id, p]));
    setReqOpen(false);
    openNew(
      list.filter((r) => r.requiredQty > 0).map((r) => ({
        ...blankItem(),
        productId: r.productId,
        description: r.name,
        casNumber: r.casNumber || "",
        specification: prods.get(r.productId)?.grade || "",
        quantity: r.requiredQty,
        unit: r.unit,
      }))
    );
  };

  const totals = useMemo(() => rows.reduce((a, r) => ({ total: a.total + r.totalAmount, paid: a.paid + r.paidAmount, due: a.due + r.dueAmount }), { total: 0, paid: 0, due: 0 }), [rows]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2"><ShoppingCart className="w-6 h-6 text-[#00488F]" /> Purchase Orders</h1>
          <p className="text-sm text-slate-500">PO format MSB/PO/2026-27/NNN · payments (total / paid / due / due date) · status matched against GRNs.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={showRequirement}><PackageSearch className="w-4 h-4" /> Required Products</Button>
          <a href="/api/purchasing/register" className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100">
            <FileSpreadsheet className="w-4 h-4" /> Purchase Register
          </a>
          <Button variant="outline" size="sm" onClick={load}><RefreshCw className="w-3.5 h-3.5" /></Button>
          {canEdit && <Button size="sm" onClick={() => openNew()}><Plus className="w-4 h-4" /> New PO</Button>}
        </div>
      </div>

      {msg && <Banner kind={msg.kind} msg={msg.text} onClose={() => setMsg(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[["PO value", totals.total, "text-slate-900"], ["Paid", totals.paid, "text-emerald-700"], ["Due", totals.due, "text-rose-700"]].map(([l, v, c]) => (
          <div key={l as string} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
            <div className="text-[11px] uppercase tracking-wide font-semibold text-slate-500">{l as string}</div>
            <div className={`text-lg font-bold tabular-nums ${c}`}>{money(v as number)}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400" />
          <input className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-slate-300" placeholder="Search PO no., supplier, quotation ref" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {["ALL", ...STATUSES].map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${status === s ? "bg-[#00488F] text-white border-[#00488F]" : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"}`}>
            {s === "ALL" ? "All" : s.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase())}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={ShoppingCart} title="No purchase orders" description="Raise a PO to a supplier, or use Required Products to build one from accepted quotations." />
        ) : (
          <table className="w-full text-sm min-w-[1200px]">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>{["PO No. / Date", "Supplier", "Materials (Qty)", "PO Total", "Paid", "Due / Due Date", "GRN Match", "Status", ""].map((h) => <th key={h} className="px-3 py-2.5 text-left font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const overdue = r.dueAmount > 0 && r.paymentDueDate && new Date(r.paymentDueDate).getTime() < Date.now();
                const m = r.grnMatch;
                return (
                  <tr key={r.id} className="border-t border-slate-100 align-top hover:bg-slate-50/60">
                    <td className="px-3 py-2.5"><div className="font-semibold text-[#00488F] whitespace-nowrap">{r.poNumber}</div><div className="text-xs text-slate-500">{dateOut(r.orderDate)}</div></td>
                    <td className="px-3 py-2.5"><div className="font-medium text-slate-800">{r.supplier.name}</div><div className="text-xs text-slate-500">{[r.supplier.city, r.supplier.state, r.supplier.country].filter(Boolean).join(", ")}</div></td>
                    <td className="px-3 py-2.5 text-xs text-slate-700 max-w-[240px]">
                      {r.items.slice(0, 3).map((it, k) => <div key={k} className="truncate">{it.description} — {qtyFmt(it.quantity)} {it.unit}</div>)}
                      {r.items.length > 3 && <div className="text-slate-400">+{r.items.length - 3} more</div>}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums font-bold whitespace-nowrap">{money(r.totalAmount)}</td>
                    <td className="px-3 py-2.5 tabular-nums whitespace-nowrap text-emerald-700">{money(r.paidAmount)}<div><Pill s={r.paymentStatus} /></div></td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="tabular-nums font-semibold text-rose-700">{money(r.dueAmount)}</div>
                      <div className="text-xs text-slate-500">{r.paymentDueDate ? dateOut(r.paymentDueDate) : "no due date"}</div>
                      {overdue && <Pill s="OVERDUE" />}
                    </td>
                    <td className="px-3 py-2.5">
                      <button onClick={() => setMatchPo(r)} className="text-left">
                        <Pill s={m.overall} label={m.overall === "RECEIVED" ? "Fully received" : m.overall === "PARTIAL" ? "Partly received" : "GRN pending"} />
                        <div className="text-xs text-slate-600 mt-1 tabular-nums">{qtyFmt(m.receivedQty)} / {qtyFmt(m.orderedQty)} qty</div>
                        <div className="text-xs text-slate-500">{r.goodsReceiptNotes.map((g) => g.grnNumber).join(", ") || "no GRN yet"}</div>
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      {canEdit ? (
                        <select value={r.status} onChange={(e) => setStatusOf(r, e.target.value)} className="text-xs rounded border border-slate-200 px-1.5 py-1 bg-white">
                          {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
                        </select>
                      ) : <Pill s={r.status} />}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1">
                        <a href={`/api/purchasing/${r.id}/pdf`} target="_blank" rel="noreferrer" className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="View PDF"><Eye className="w-4 h-4" /></a>
                        <a href={`/api/purchasing/${r.id}/pdf?download=1`} className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="Download PDF"><Download className="w-4 h-4" /></a>
                        <button onClick={() => setPayPo(r)} className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="Payments"><Wallet className="w-4 h-4" /></button>
                        <button onClick={() => setMatchPo(r)} className="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="PO vs GRN"><ClipboardCheck className="w-4 h-4" /></button>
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

      {/* ---------------- PO form ---------------- */}
      <DocPanel
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit ${editing.poNumber}` : "New Purchase Order"}
        subtitle="Number is given automatically (MSB/PO/2026-27/NNN). Printed with purchases@ email."
        footer={
          <>
            {formErr && <span className="mr-auto text-sm text-rose-700">{formErr}</span>}
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} isLoading={saving}>{editing ? "Save Changes" : "Create PO"}</Button>
          </>
        }
      >
        <Section title="Supplier & references">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <F label="Supplier *" className="md:col-span-2">
              <Sel
                value={form.supplierId}
                onChange={(e) => {
                  const s = suppliers.find((x) => x.id === e.target.value);
                  set({ supplierId: e.target.value, placeOfSupply: s ? guessPlaceOfSupply(s.state, s.country) : form.placeOfSupply });
                }}
                options={[{ value: "", label: "— Select supplier —" }, ...suppliers.map((s) => ({ value: s.id, label: `${s.name}${s.city ? ` (${s.city})` : ""}${s.isBlocked ? " — BLOCKED" : ""}` }))]}
              />
            </F>
            <F label="PO Date"><TI type="date" value={form.orderDate} onChange={(e) => set({ orderDate: e.target.value })} /></F>
            {editing ? <F label="Status"><Sel value={form.status} onChange={(e) => set({ status: e.target.value })} options={STATUSES} /></F> : <F label="Save as"><Sel value={form.status} onChange={(e) => set({ status: e.target.value })} options={[{ value: "ISSUED", label: "Issued" }, { value: "DRAFT", label: "Draft" }]} /></F>}
            {supplier && (
              <div className={`md:col-span-4 text-xs rounded-lg px-3 py-2 ${supplier.isBlocked ? "bg-rose-50 text-rose-800" : "bg-slate-50 text-slate-600"}`}>
                {supplier.isBlocked ? `Blocked: ${supplier.blockReason || "contact admin"}` : [supplier.address, supplier.city, supplier.state, supplier.country, supplier.gstin ? `GSTIN ${supplier.gstin}` : "", supplier.phone, supplier.email].filter(Boolean).join(" · ")}
              </div>
            )}
            <F label="Supplier Quotation / PI No. & Date"><TI value={form.supplierQuotationRef} onChange={(e) => set({ supplierQuotationRef: e.target.value })} /></F>
            <F label="Quotation Valid Till"><TI type="date" value={form.quotationValidTill} onChange={(e) => set({ quotationValidTill: e.target.value })} /></F>
            <F label="Required Delivery Date"><TI type="date" value={form.requiredDeliveryDate} onChange={(e) => set({ requiredDeliveryDate: e.target.value })} /></F>
            <F label="Against Customer Order / Ref."><TI value={form.customerOrderRef} onChange={(e) => set({ customerOrderRef: e.target.value })} /></F>
            <F label="Place of Supply (Telangana = CGST+SGST, else IGST)"><Sel value={form.placeOfSupply} onChange={(e) => set({ placeOfSupply: e.target.value })} options={STATES} /></F>
            <F label="Reverse Charge"><Sel value={form.reverseCharge} onChange={(e) => set({ reverseCharge: e.target.value })} options={["No", "Yes"]} /></F>
          </div>
        </Section>
        <Section title="Delivery & commercial terms">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <F label="Deliver To (blank = our registered address)" className="md:col-span-2"><TI value={form.deliverToAddress} onChange={(e) => set({ deliverToAddress: e.target.value })} /></F>
            <F label="Delivery State"><Sel value={form.deliveryState} onChange={(e) => set({ deliveryState: e.target.value })} options={STATES} /></F>
            <F label="Contact at Delivery"><TI value={form.deliveryContact} onChange={(e) => set({ deliveryContact: e.target.value })} /></F>
            <F label="Payment Terms"><TI value={form.paymentTerms} onChange={(e) => set({ paymentTerms: e.target.value })} /></F>
            <F label="Delivery Terms"><TI value={form.deliveryTerms} onChange={(e) => set({ deliveryTerms: e.target.value })} /></F>
            <F label="Mode of Transport"><TI value={form.modeOfTransport} onChange={(e) => set({ modeOfTransport: e.target.value })} /></F>
            <F label="Freight Terms"><TI value={form.freightTerms} onChange={(e) => set({ freightTerms: e.target.value })} /></F>
            <F label="Freight / Packing / Other (incl. GST)"><TI type="number" step="any" value={form.freightAmount} onChange={(e) => set({ freightAmount: e.target.value })} /></F>
            <F label="Round Off"><TI type="number" step="any" value={form.roundOff} onChange={(e) => set({ roundOff: e.target.value })} /></F>
            <F label="Payment Due Date"><TI type="date" value={form.paymentDueDate} onChange={(e) => set({ paymentDueDate: e.target.value })} /></F>
          </div>
        </Section>
        <Section title="Materials">
          <DocItemsEditor items={items} onChange={setItems} products={products} />
          <div className="mt-3"><TotalsBox items={items} placeOfSupply={form.placeOfSupply} freight={form.freightAmount} roundOff={form.roundOff} totalLabel="Total PO Value" /></div>
        </Section>
        <Section title="Terms & internal notes">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <F label="Terms & Conditions"><TA rows={4} value={form.terms} onChange={(e) => set({ terms: e.target.value })} placeholder="Leave blank to print the standard PO Terms from Company Profile" /></F>
            <F label="Internal notes (not printed)"><TA rows={4} value={form.notes} onChange={(e) => set({ notes: e.target.value })} /></F>
          </div>
        </Section>
      </DocPanel>

      {payPo && <PaymentsModal po={payPo} canEdit={canEdit} onClose={() => setPayPo(null)} onChanged={async () => { await load(); }} rows={rows} />}

      {matchPo && (
        <Modal isOpen onClose={() => setMatchPo(null)} title={`PO vs GRN — ${matchPo.poNumber}`} description={`${matchPo.supplier.name} · ${matchPo.goodsReceiptNotes.length} GRN(s)`} maxWidth="2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-xs min-w-[800px]">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                <tr>{["Material", "Ordered", "Received (accepted)", "Rejected", "Balance", "PO Value", "Received Value", "GRN No(s).", "GRN Remarks", "Status"].map((h) => <th key={h} className="px-2 py-2 text-left">{h}</th>)}</tr>
              </thead>
              <tbody>
                {matchPo.grnMatch.lines.map((l) => (
                  <tr key={l.itemId} className="border-t border-slate-100 align-top">
                    <td className="px-2 py-2 font-medium">{l.description}</td>
                    <td className="px-2 py-2 tabular-nums">{qtyFmt(l.ordered)} {l.unit}</td>
                    <td className="px-2 py-2 tabular-nums">{qtyFmt(l.received)}</td>
                    <td className="px-2 py-2 tabular-nums">{qtyFmt(l.rejected)}</td>
                    <td className="px-2 py-2 tabular-nums font-semibold">{qtyFmt(l.balance)}</td>
                    <td className="px-2 py-2 tabular-nums">{money(l.orderedValue)}</td>
                    <td className="px-2 py-2 tabular-nums">{money(l.receivedValue)}</td>
                    <td className="px-2 py-2">{l.grns.join(", ") || "—"}</td>
                    <td className="px-2 py-2 text-slate-600">{l.remarks || "—"}</td>
                    <td className="px-2 py-2"><Pill s={l.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-slate-500">GRNs are matched to this PO when the GRN is linked to it (choose the PO on the GRN form). Lines match by product, otherwise by material name.</p>
        </Modal>
      )}

      {reqOpen && (
        <Modal isOpen onClose={() => setReqOpen(false)} title="Required Products" description="Required = accepted quotation qty − closing stock − open PO qty" maxWidth="2xl">
          {!req ? (
            <p className="text-sm text-slate-500">Calculating…</p>
          ) : req.length === 0 ? (
            <p className="text-sm text-slate-500">No accepted quotations with products from the master yet.</p>
          ) : (
            <>
              <div className="overflow-x-auto max-h-[55vh]">
                <table className="w-full text-xs min-w-[760px]">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] sticky top-0">
                    <tr>{["Product", "Accepted Qty", "Closing Stock", "Open PO Qty", "Required", "Quotations", "Open POs"].map((h) => <th key={h} className="px-2 py-2 text-left">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {req.map((r) => (
                      <tr key={r.productId} className="border-t border-slate-100">
                        <td className="px-2 py-1.5 font-medium">{r.name}<div className="text-slate-400">{r.customers}</div></td>
                        <td className="px-2 py-1.5 tabular-nums">{qtyFmt(r.acceptedQty)} {r.unit}</td>
                        <td className="px-2 py-1.5 tabular-nums">{qtyFmt(r.closingStock)}</td>
                        <td className="px-2 py-1.5 tabular-nums">{qtyFmt(r.openPoQty)}</td>
                        <td className={`px-2 py-1.5 tabular-nums font-bold ${r.requiredQty > 0 ? "text-rose-700" : "text-emerald-700"}`}>{qtyFmt(r.requiredQty)}</td>
                        <td className="px-2 py-1.5">{r.quotations}</td>
                        <td className="px-2 py-1.5">{r.openPos || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <a href="/api/inventory/requirement?format=xlsx" className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"><FileSpreadsheet className="w-4 h-4" /> Download</a>
                {canEdit && req.some((r) => r.requiredQty > 0) && <Button size="sm" onClick={() => poFromRequirement(req)}>Create PO for required qty</Button>}
              </div>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}

function PaymentsModal({ po, rows, canEdit, onClose, onChanged }: { po: PORow; rows: PORow[]; canEdit: boolean; onClose: () => void; onChanged: () => Promise<void> }) {
  const cur = rows.find((r) => r.id === po.id) || po;
  const [f, setF] = useState({ amount: "", paymentDate: dateIn(new Date()), paymentMethod: "NEFT/RTGS", referenceNumber: "", notes: "", paymentDueDate: dateIn(cur.paymentDueDate) });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setErr(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/purchasing/${po.id}/payments`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
      const j = await res.json();
      if (!res.ok) return setErr(j.error);
      setF((x) => ({ ...x, amount: "", referenceNumber: "", notes: "" }));
      await onChanged();
    } finally {
      setBusy(false);
    }
  };
  const del = async (id: string) => {
    if (!confirm("Remove this payment entry?")) return;
    await fetch(`/api/purchasing/${po.id}/payments?paymentId=${id}`, { method: "DELETE" });
    await onChanged();
  };
  return (
    <Modal isOpen onClose={onClose} title={`Payments — ${cur.poNumber}`} description={cur.supplier.name} maxWidth="xl">
      <div className="grid grid-cols-3 gap-3 mb-4">
        {[["Total", cur.totalAmount, "text-slate-900"], ["Paid", cur.paidAmount, "text-emerald-700"], ["Due", cur.dueAmount, "text-rose-700"]].map(([l, v, c]) => (
          <div key={l as string} className="rounded-lg bg-slate-50 px-3 py-2">
            <div className="text-[10px] uppercase font-semibold text-slate-500">{l as string}</div>
            <div className={`font-bold tabular-nums ${c}`}>{money(v as number)}</div>
          </div>
        ))}
      </div>
      <table className="w-full text-xs mb-4">
        <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]"><tr>{["Date", "Amount", "Mode", "Reference", "Notes", ""].map((h) => <th key={h} className="px-2 py-1.5 text-left">{h}</th>)}</tr></thead>
        <tbody>
          {cur.payments.length === 0 && <tr><td colSpan={6} className="px-2 py-3 text-slate-400">No payments recorded yet.</td></tr>}
          {cur.payments.map((p) => (
            <tr key={p.id} className="border-t border-slate-100">
              <td className="px-2 py-1.5">{dateOut(p.paymentDate)}</td>
              <td className="px-2 py-1.5 tabular-nums font-semibold">{money(p.amount)}</td>
              <td className="px-2 py-1.5">{p.paymentMethod}</td>
              <td className="px-2 py-1.5">{p.referenceNumber || "—"}</td>
              <td className="px-2 py-1.5">{p.notes || ""}</td>
              <td className="px-2 py-1.5">{canEdit && <button onClick={() => del(p.id)} className="text-rose-600 hover:underline">remove</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {canEdit && cur.dueAmount > 0 && (
        <div className="rounded-lg border border-slate-200 p-3 space-y-3">
          <div className="text-xs font-bold text-[#00488F] uppercase">Record a payment</div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <F label="Amount (Rs.) *"><TI type="number" step="any" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder={String(cur.dueAmount.toFixed(2))} /></F>
            <F label="Payment Date"><TI type="date" value={f.paymentDate} onChange={(e) => setF({ ...f, paymentDate: e.target.value })} /></F>
            <F label="Mode"><Sel value={f.paymentMethod} onChange={(e) => setF({ ...f, paymentMethod: e.target.value })} options={["NEFT/RTGS", "IMPS/UPI", "Cheque", "Cash", "LC", "Other"]} /></F>
            <F label="UTR / Cheque No."><TI value={f.referenceNumber} onChange={(e) => setF({ ...f, referenceNumber: e.target.value })} /></F>
            <F label="Next Due Date (balance)"><TI type="date" value={f.paymentDueDate} onChange={(e) => setF({ ...f, paymentDueDate: e.target.value })} /></F>
            <F label="Notes"><TI value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></F>
          </div>
          {err && <p className="text-sm text-rose-700">{err}</p>}
          <div className="flex justify-end"><Button size="sm" onClick={add} isLoading={busy}>Save Payment</Button></div>
        </div>
      )}
    </Modal>
  );
}
