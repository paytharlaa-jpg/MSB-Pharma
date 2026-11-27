"use client";

import React, { useRef, useState } from "react";
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

/**
 * Generic two-step Excel / CSV upload: "Check file" (server preview) → "Import".
 * The endpoint must accept multipart `file` (+ `preview=1`) and return
 * { total, errors, sample } for a preview and { added, skipped?, errors } after import.
 */
export function BulkUploadModal({
  title,
  description,
  endpoint,
  templateHref,
  itemLabel,
  sampleLabel,
  onClose,
  onDone,
}: {
  title: string;
  description: string;
  endpoint: string;
  templateHref: string;
  itemLabel: string;
  sampleLabel: (row: Record<string, unknown>) => string;
  onClose: () => void;
  onDone: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{ total: number; errors: string[]; sample: Record<string, unknown>[] } | null>(null);
  const [result, setResult] = useState<{ added: number; skipped?: number; errors?: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (isPreview: boolean) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (isPreview) fd.append("preview", "1");
      const res = await fetch(endpoint, { method: "POST", body: fd });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Upload failed");
      if (isPreview) setPreview(j);
      else {
        setResult(j);
        onDone();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={title} description={description} maxWidth="lg">
      <div className="space-y-4 text-sm">
        <a href={templateHref} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B4DB3] hover:underline">
          <FileSpreadsheet className="w-3.5 h-3.5" />
          Download the upload template
        </a>
        <div onClick={() => fileRef.current?.click()} className="cursor-pointer rounded-xl border-2 border-dashed border-slate-300 hover:border-[#1B4DB3] p-6 text-center">
          <Upload className="w-6 h-6 mx-auto text-slate-400" />
          <p className="mt-2 font-semibold text-slate-700">{file ? file.name : "Choose an Excel (.xlsx) or CSV file"}</p>
          <p className="text-xs text-slate-500">Max 10 MB</p>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              setFile(e.target.files?.[0] || null);
              setPreview(null);
              setResult(null);
            }}
          />
        </div>
        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}
        {preview && !result && (
          <div className="rounded-lg border border-slate-200 p-3 space-y-2">
            <p className="text-xs font-bold text-slate-800">
              {preview.total} {itemLabel} found
            </p>
            {preview.sample.length > 0 && <p className="text-[11px] text-slate-500 truncate">{preview.sample.map(sampleLabel).join(" · ")}</p>}
            {preview.errors.length > 0 && <p className="text-[11px] text-amber-700">{preview.errors.slice(0, 6).join(" · ")}</p>}
          </div>
        )}
        {result && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            Added {result.added} {itemLabel}
            {result.skipped ? `, skipped ${result.skipped} already present` : ""}.
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <Button variant="outline" size="sm" onClick={onClose}>
            {result ? "Close" : "Cancel"}
          </Button>
          {!result &&
            (preview ? (
              <Button size="sm" isLoading={busy} onClick={() => send(false)} disabled={!preview.total}>
                Import {preview.total} {itemLabel}
              </Button>
            ) : (
              <Button size="sm" isLoading={busy} onClick={() => send(true)} disabled={!file}>
                Check file
              </Button>
            ))}
        </div>
      </div>
    </Modal>
  );
}
