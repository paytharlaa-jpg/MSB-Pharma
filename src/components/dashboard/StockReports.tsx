"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FileSpreadsheet, RefreshCw, X } from "lucide-react";
import { qtyFmt, dateIn, dateOut } from "./DocForm";

interface LedgerRow { productId: string; sku: string; name: string; category: string; unit: string; opening: number; receipts: number; dispatches: number; adjustments: number; closing: number; minimumStock: number }
interface Move { date: string; type: string; documentRef: string | null; batch: string; reason: string; receipt: number; dispatch: number; balance: number }

const fyStart = () => {
  const n = new Date();
  return dateIn(new Date(n.getMonth() >= 3 ? n.getFullYear() : n.getFullYear() - 1, 3, 1, 12));
};

/** Opening / receipts / dispatches / closing per product for a period, with drill-down and download. */
export function StockLedger() {
  const [from, setFrom] = useState(fyStart());
  const [to, setTo] = useState(dateIn(new Date()));
  const [all, setAll] = useState(true);
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<LedgerRow[] | null>(null);
  const [detail, setDetail] = useState<{ row: LedgerRow; opening: number; rows: Move[]; closing: number } | null>(null);

  const qs = `from=${from}&to=${to}${all ? "&all=1" : ""}`;
  const load = useCallback(async () => {
    setRows(null);
    const j = await fetch(`/api/inventory/ledger?${qs}`).then((r) => r.json());
    setRows(j.rows || []);
  }, [qs]);
  useEffect(() => {
    load();
  }, [load]);

  const open = async (row: LedgerRow) => {
    const j = await fetch(`/api/inventory/ledger?${qs}&productId=${row.productId}`).then((r) => r.json());
    setDetail({ row, opening: j.opening, rows: j.rows, closing: j.closing });
  };

  const shown = (rows || []).filter((r) => !q.trim() || `${r.name} ${r.sku} ${r.category}`.toLowerCase().includes(q.trim().toLowerCase()));
  const sum = (k: keyof LedgerRow) => shown.reduce((a, r) => a + (r[k] as number), 0);

  return (
    <div className="space-y-3">
      <div className="p-3 rounded-xl bg-white border border-slate-200 flex flex-wrap items-end gap-3">
        <label className="text-[11px] font-semibold text-slate-600">From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="block mt-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs" /></label>
        <label className="text-[11px] font-semibold text-slate-600">To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="block mt-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs" /></label>
        <input placeholder="Filter product / category" value={q} onChange={(e) => setQ(e.target.value)} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs w-56" />
        <label className="text-xs text-slate-600 flex items-center gap-1.5 pb-1.5"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Show all products (untick for only products with stock or movement)</label>
        <div className="ml-auto flex gap-2">
          <button onClick={load} className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50" title="Refresh"><RefreshCw className="w-3.5 h-3.5" /></button>
          <a href={`/api/inventory/ledger?${qs}&format=xlsx`} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"><FileSpreadsheet className="w-4 h-4" /> Download Ledger</a>
        </div>
      </div>
      <div className="rounded-xl bg-white border border-slate-200 overflow-x-auto">
        {!rows ? (
          <div className="p-10 text-center text-xs text-slate-400">Loading…</div>
        ) : shown.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">No stock or movements in this period. Receipts come from GRNs, dispatches from tax / export invoices.</div>
        ) : (
          <table className="w-full text-xs min-w-[860px]">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
              <tr>{["Product", "Category", "Unit", "Opening", "Receipts", "Dispatches", "Adjustments", "Closing"].map((h, i) => <th key={h} className={`px-3 py-2 ${i > 2 ? "text-right" : "text-left"}`}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.productId} onClick={() => open(r)} className="border-t border-slate-100 hover:bg-sky-50/60 cursor-pointer">
                  <td className="px-3 py-2 font-medium text-slate-800">{r.name}<span className="ml-1 text-slate-400">{r.sku}</span></td>
                  <td className="px-3 py-2 text-slate-500">{r.category}</td>
                  <td className="px-3 py-2">{r.unit}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{qtyFmt(r.opening)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-emerald-700">{qtyFmt(r.receipts)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-rose-700">{qtyFmt(r.dispatches)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{qtyFmt(r.adjustments)}</td>
                  <td className={`px-3 py-2 text-right tabular-nums font-bold ${r.closing < 0 ? "text-rose-700" : r.closing <= r.minimumStock ? "text-amber-700" : "text-slate-900"}`}>{qtyFmt(r.closing)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold">
                <td className="px-3 py-2" colSpan={3}>Total ({shown.length} products)</td>
                {(["opening", "receipts", "dispatches", "adjustments", "closing"] as const).map((k) => <td key={k} className="px-3 py-2 text-right tabular-nums">{qtyFmt(sum(k))}</td>)}
              </tr>
            </tbody>
          </table>
        )}
      </div>
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4" onClick={() => setDetail(null)}>
          <div className="w-full max-w-4xl bg-white rounded-xl shadow-2xl max-h-[85vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-3 border-b">
              <div><h3 className="font-bold text-slate-900">{detail.row.name}</h3><p className="text-xs text-slate-500">Stock ledger {dateOut(from)} – {dateOut(to)} · {detail.row.unit}</p></div>
              <button onClick={() => setDetail(null)} className="p-1 rounded hover:bg-slate-100"><X className="w-4 h-4" /></button>
            </div>
            <div className="overflow-y-auto p-4">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr>{["Date", "Document", "Batch", "Particulars", "Receipt", "Dispatch", "Balance"].map((h, i) => <th key={h} className={`px-2 py-1.5 ${i > 3 ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
                <tbody>
                  <tr className="bg-slate-50/60"><td className="px-2 py-1.5" colSpan={6}>Opening balance</td><td className="px-2 py-1.5 text-right font-semibold tabular-nums">{qtyFmt(detail.opening)}</td></tr>
                  {detail.rows.map((m, i) => (
                    <tr key={i} className="border-t border-slate-100">
                      <td className="px-2 py-1.5 whitespace-nowrap">{dateOut(m.date)}</td>
                      <td className="px-2 py-1.5 font-medium">{m.documentRef || m.type.replace(/_/g, " ")}</td>
                      <td className="px-2 py-1.5">{m.batch}</td>
                      <td className="px-2 py-1.5 text-slate-600">{m.reason}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-emerald-700">{m.receipt ? qtyFmt(m.receipt) : ""}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-rose-700">{m.dispatch ? qtyFmt(m.dispatch) : ""}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums font-semibold">{qtyFmt(m.balance)}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-slate-300 font-bold"><td className="px-2 py-1.5" colSpan={6}>Closing balance</td><td className="px-2 py-1.5 text-right tabular-nums">{qtyFmt(detail.closing)}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface ReqRow { productId: string; name: string; sku: string; category: string; unit: string; acceptedQty: number; closingStock: number; openPoQty: number; requiredQty: number; quotations: string; customers: string; openPos: string }

/** Purchase requirement = accepted quotation qty − closing stock − open PO qty. */
export function RequirementReport() {
  const [rows, setRows] = useState<ReqRow[] | null>(null);
  const load = useCallback(async () => {
    setRows(null);
    const j = await fetch("/api/inventory/requirement").then((r) => r.json());
    setRows(j.rows || []);
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <div className="space-y-3">
      <div className="p-3 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center gap-3">
        <p className="text-xs text-slate-600"><b>Required Qty</b> = Accepted Quotation Qty − Closing Stock − Open PO Qty (ordered on open POs, less what GRNs already received).</p>
        <div className="ml-auto flex gap-2">
          <button onClick={load} className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50" title="Refresh"><RefreshCw className="w-3.5 h-3.5" /></button>
          <a href="/api/inventory/requirement?format=xlsx" className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"><FileSpreadsheet className="w-4 h-4" /> Download</a>
        </div>
      </div>
      <div className="rounded-xl bg-white border border-slate-200 overflow-x-auto">
        {!rows ? (
          <div className="p-10 text-center text-xs text-slate-400">Calculating…</div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">No accepted quotations yet. Mark a quotation “Accepted” (or issue a proforma from it) to see what must be purchased.</div>
        ) : (
          <table className="w-full text-xs min-w-[900px]">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
              <tr>{["Product", "Accepted Qty", "Closing Stock", "Open PO Qty", "Required Qty", "Quotations / Customers", "Open POs"].map((h, i) => <th key={h} className={`px-3 py-2 ${i > 0 && i < 5 ? "text-right" : "text-left"}`}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.productId} className="border-t border-slate-100">
                  <td className="px-3 py-2 font-medium text-slate-800">{r.name}<div className="text-slate-400">{r.category}</div></td>
                  <td className="px-3 py-2 text-right tabular-nums">{qtyFmt(r.acceptedQty)} {r.unit}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{qtyFmt(r.closingStock)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{qtyFmt(r.openPoQty)}</td>
                  <td className={`px-3 py-2 text-right tabular-nums font-bold ${r.requiredQty > 0 ? "text-rose-700" : "text-emerald-700"}`}>{qtyFmt(r.requiredQty)}</td>
                  <td className="px-3 py-2 text-slate-600">{r.quotations}<div className="text-slate-400">{r.customers}</div></td>
                  <td className="px-3 py-2 text-slate-600">{r.openPos || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
