"use client";

import React, { useState } from "react";
import { Boxes, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface Batch {
  id: string;
  batchNumber: string;
  currentQuantity: number;
  expiryDate: string | null;
}

const NEW = "__new__";
const inputCls = "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#00488F]/20 focus:border-[#00488F]";
const qty = (n: number) => (Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 });

/**
 * "Stock" section of the product Edit window: shows stock per batch and lets staff add stock
 * (to a batch or a new batch), remove stock, or set the exact counted quantity. Every change is
 * recorded as a stock adjustment, so it appears in the Stock Ledger.
 */
export function ProductStockPanel({
  productId,
  unit,
  initialBatches,
  onChanged,
}: {
  productId: string;
  unit: string;
  initialBatches: Batch[];
  onChanged: () => void;
}) {
  const [batches, setBatches] = useState<Batch[]>(initialBatches);
  const [batchId, setBatchId] = useState(initialBatches[0]?.id || NEW);
  const [action, setAction] = useState<"INCREASE" | "DECREASE" | "RECONCILIATION">("INCREASE");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [newBatch, setNewBatch] = useState({ batchNumber: "", mfgDate: "", expiryDate: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const total = batches.reduce((s, b) => s + (b.currentQuantity || 0), 0);
  const isNew = batchId === NEW;

  const save = async () => {
    setMsg(null);
    const q = Number(quantity);
    if (!(q >= 0) || quantity === "" || (q === 0 && action !== "RECONCILIATION")) return setMsg({ ok: false, text: "Enter the quantity" });
    if (isNew && !newBatch.batchNumber.trim()) return setMsg({ ok: false, text: "Enter the new batch number" });
    if (!isNew && !reason.trim()) return setMsg({ ok: false, text: "Enter a reason (e.g. opening stock, physical count, damaged)" });
    setBusy(true);
    try {
      const body = isNew
        ? {
            actionType: "CREATE_BATCH",
            productId,
            batchNumber: newBatch.batchNumber.trim(),
            mfgDate: newBatch.mfgDate || null,
            expiryDate: newBatch.expiryDate || null,
            initialQuantity: q,
            notes: reason.trim() || null,
          }
        : { actionType: "ADJUST", batchId, type: action, quantityChange: q, reason: reason.trim() };
      const res = await fetch("/api/inventory", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Could not update stock");
      const b = j.batch as Batch;
      setBatches((list) => (isNew ? [...list, b] : list.map((x) => (x.id === b.id ? { ...x, currentQuantity: b.currentQuantity } : x))));
      setBatchId(b.id);
      setQuantity("");
      setReason("");
      setNewBatch({ batchNumber: "", mfgDate: "", expiryDate: "" });
      setMsg({ ok: true, text: `Stock updated: batch ${b.batchNumber} now has ${qty(b.currentQuantity)} ${unit}` });
      onChanged();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not update stock" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold text-[#00488F] flex items-center gap-1.5">
          <Boxes className="w-4 h-4" /> Stock
        </p>
        <p className="text-slate-700">
          Current stock: <b>{qty(total)} {unit}</b> in {batches.length} batch(es)
        </p>
      </div>

      {batches.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {batches.map((b) => (
            <span key={b.id} className="rounded-full bg-white border border-slate-200 px-2 py-0.5 font-mono text-[11px]">
              {b.batchNumber}: {qty(b.currentQuantity)}
            </span>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="font-semibold text-slate-600">
          Batch
          <select className={`${inputCls} mt-1`} value={batchId} onChange={(e) => { setBatchId(e.target.value); setMsg(null); }}>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.batchNumber} ({qty(b.currentQuantity)} {unit})
              </option>
            ))}
            <option value={NEW}>+ New batch (add stock)</option>
          </select>
        </label>
        {isNew ? (
          <label className="font-semibold text-slate-600">
            New Batch Number *
            <input className={`${inputCls} mt-1`} value={newBatch.batchNumber} onChange={(e) => setNewBatch({ ...newBatch, batchNumber: e.target.value })} placeholder="e.g. B-2026-001" />
          </label>
        ) : (
          <label className="font-semibold text-slate-600">
            Action
            <select className={`${inputCls} mt-1`} value={action} onChange={(e) => setAction(e.target.value as typeof action)}>
              <option value="INCREASE">Add stock</option>
              <option value="DECREASE">Remove stock</option>
              <option value="RECONCILIATION">Set exact quantity (physical count)</option>
            </select>
          </label>
        )}
        {isNew && (
          <>
            <label className="font-semibold text-slate-600">
              Mfg Date
              <input type="date" className={`${inputCls} mt-1`} value={newBatch.mfgDate} onChange={(e) => setNewBatch({ ...newBatch, mfgDate: e.target.value })} />
            </label>
            <label className="font-semibold text-slate-600">
              Expiry / Retest Date
              <input type="date" className={`${inputCls} mt-1`} value={newBatch.expiryDate} onChange={(e) => setNewBatch({ ...newBatch, expiryDate: e.target.value })} />
            </label>
          </>
        )}
        <label className="font-semibold text-slate-600">
          Quantity ({unit}) *
          <input type="number" min="0" step="any" className={`${inputCls} mt-1`} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </label>
        <label className="font-semibold text-slate-600">
          Reason {isNew ? "(optional)" : "*"}
          <input className={`${inputCls} mt-1`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={isNew ? "e.g. opening stock" : "e.g. physical count, damaged, sample"} />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {msg && (
          <span className={`mr-auto flex items-center gap-1.5 font-semibold ${msg.ok ? "text-emerald-700" : "text-rose-700"}`}>
            {msg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {msg.text}
          </span>
        )}
        <Button type="button" size="sm" variant="outline" onClick={save} isLoading={busy}>
          Update Stock
        </Button>
      </div>
      <p className="text-[11px] text-slate-500">
        Saved straight away and recorded in the Stock Ledger. Stock also changes by itself from GRNs (in) and invoices (out).
      </p>
    </div>
  );
}
