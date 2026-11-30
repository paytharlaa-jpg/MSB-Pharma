"use client";

import React, { useEffect, useRef, useState } from "react";
import { FolderTree, Upload, Download, Pencil, Trash2, Plus, FileSpreadsheet, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  _count?: { products: number };
}

/** Product Master toolbar: manage categories, bulk upload, download the product list. */
export function ProductMasterTools({ onChanged, isSuperAdmin, canEdit }: { onChanged: () => void; isSuperAdmin: boolean; canEdit: boolean }) {
  const [catOpen, setCatOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setCatOpen(true)}>
        <FolderTree className="w-3.5 h-3.5" />
        <span>Categories</span>
      </Button>
      {canEdit && (
        <Button variant="outline" size="sm" onClick={() => setUploadOpen(true)}>
          <Upload className="w-3.5 h-3.5" />
          <span>Bulk Upload</span>
        </Button>
      )}
      <a
        href="/api/products/export"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
      >
        <Download className="w-3.5 h-3.5" />
        Download List
      </a>
      {catOpen && <CategoryManager onClose={() => setCatOpen(false)} onChanged={onChanged} canEdit={canEdit} />}
      {uploadOpen && <BulkUpload onClose={() => setUploadOpen(false)} onChanged={onChanged} isSuperAdmin={isSuperAdmin} />}
    </>
  );
}

function CategoryManager({ onClose, onChanged, canEdit }: { onClose: () => void; onChanged: () => void; canEdit: boolean }) {
  const [cats, setCats] = useState<Category[]>([]);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [moveTo, setMoveTo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const j = await (await fetch("/api/categories")).json();
    if (j.success) setCats(j.categories);
  };
  useEffect(() => {
    load();
  }, []);

  const call = async (url: string, init: RequestInit) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Request failed");
      await load();
      onChanged();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Product Categories" description="Create, rename or delete categories. Products in a deleted category are moved to another one." maxWidth="lg">
      <div className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}
        <div className="rounded-lg border border-slate-200 divide-y divide-slate-100">
          {cats.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              {editing?.id === c.id ? (
                <form
                  className="flex flex-1 flex-wrap gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await call(`/api/categories/${c.id}`, { method: "PUT", body: JSON.stringify({ name: editing.name, description: editing.description }) })) setEditing(null);
                  }}
                >
                  <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="flex-1 min-w-[160px] text-sm rounded-md border border-slate-300 px-2.5 py-1.5" required />
                  <input
                    value={editing.description || ""}
                    onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                    placeholder="Description (optional)"
                    className="flex-[2] min-w-[200px] text-sm rounded-md border border-slate-300 px-2.5 py-1.5"
                  />
                  <Button type="submit" size="sm" isLoading={busy}>
                    Save
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                </form>
              ) : (
                <>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{c.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{c.description || "No description"}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">{c._count?.products ?? 0} products</span>
                    {canEdit && (
                      <>
                        <button onClick={() => setEditing(c)} className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100" title="Rename">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            setDeleting(c);
                            setMoveTo(cats.find((x) => x.id !== c.id)?.id || "");
                          }}
                          className="p-1.5 rounded-md text-rose-500 hover:bg-rose-50"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>

        {deleting && (
          <div className="p-4 rounded-lg border border-rose-200 bg-rose-50/60 space-y-3">
            <p className="text-sm font-semibold text-rose-800">Delete category &quot;{deleting.name}&quot;?</p>
            {(deleting._count?.products ?? 0) > 0 && (
              <label className="block text-xs text-slate-700">
                Move its {deleting._count?.products} products to:
                <select value={moveTo} onChange={(e) => setMoveTo(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm">
                  {cats
                    .filter((x) => x.id !== deleting.id)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="danger"
                isLoading={busy}
                onClick={async () => {
                  if (await call(`/api/categories/${deleting.id}${moveTo ? `?moveTo=${moveTo}` : ""}`, { method: "DELETE" })) setDeleting(null);
                }}
              >
                Delete category
              </Button>
              <Button size="sm" variant="outline" onClick={() => setDeleting(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {canEdit && (
          <form
            className="p-4 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await call("/api/categories", { method: "POST", body: JSON.stringify({ name: newName, description: newDesc }) })) {
                setNewName("");
                setNewDesc("");
              }
            }}
          >
            <p className="text-xs font-bold text-[#1B4DB3]">Add a new category</p>
            <div className="flex flex-wrap gap-2">
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Category name" className="flex-1 min-w-[160px] text-sm rounded-md border border-slate-300 px-2.5 py-1.5" required />
              <input value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Description (optional)" className="flex-[2] min-w-[200px] text-sm rounded-md border border-slate-300 px-2.5 py-1.5" />
              <Button type="submit" size="sm" isLoading={busy}>
                <Plus className="w-3.5 h-3.5" />
                Add
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}

interface PreviewResult {
  total: number;
  byCategory: Record<string, number>;
  errors: string[];
  sample: { category: string; name: string; casNumber?: string }[];
}

function BulkUpload({ onClose, onChanged, isSuperAdmin }: { onClose: () => void; onChanged: () => void; isSuperAdmin: boolean }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<"append" | "replace">("append");
  // Optional: put every product in the file into one existing category
  const [categoryId, setCategoryId] = useState("");
  const [cats, setCats] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    fetch("/api/categories")
      .then((r) => r.json())
      .then((j) => setCats(j.categories || []))
      .catch(() => {});
  }, []);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [result, setResult] = useState<{ added: number; skipped: number; removed: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (isPreview: boolean) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("mode", mode);
      if (categoryId) fd.append("categoryId", categoryId);
      if (isPreview) fd.append("preview", "1");
      const res = await fetch("/api/products/import", { method: "POST", body: fd });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Upload failed");
      if (isPreview) setPreview(j);
      else {
        setResult(j);
        onChanged();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Bulk Product Upload" description="Upload the catalogue workbook (one sheet per category) or the simple template." maxWidth="lg">
      <div className="space-y-4 text-sm">
        <a href="/api/products/template" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B4DB3] hover:underline">
          <FileSpreadsheet className="w-3.5 h-3.5" />
          Download the upload template
        </a>
        <div
          onClick={() => fileRef.current?.click()}
          className="cursor-pointer rounded-xl border-2 border-dashed border-slate-300 hover:border-[#1B4DB3] p-6 text-center"
        >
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
        <label className="block text-xs font-semibold text-slate-700">
          Category for these products
          <select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPreview(null);
              setResult(null);
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
          >
            <option value="">Use the category named in the file (Category column or sheet name)</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                Put all products into: {c.name}
              </option>
            ))}
          </select>
          <span className="block mt-1 font-normal text-[11px] text-slate-500">
            Category names in the file must match an existing category (e.g. &quot;Veterinary API&quot; matches &quot;Veterinary API&apos;s&quot;). Unknown names are listed and skipped.
          </span>
        </label>
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="radio" checked={mode === "append"} onChange={() => setMode("append")} />
            Add new products (skip names already in that category)
          </label>
          {isSuperAdmin && (
            <label className="flex items-center gap-2 text-xs cursor-pointer text-rose-700">
              <input type="radio" checked={mode === "replace"} onChange={() => setMode("replace")} />
              Replace the whole catalogue
            </label>
          )}
        </div>
        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}
        {preview && !result && (
          <div className="rounded-lg border border-slate-200 p-3 space-y-2">
            <p className="text-xs font-bold text-slate-800">{preview.total} products found</p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(preview.byCategory).map(([k, v]) => (
                <span key={k} className="rounded-full bg-[#EAF1FB] px-2.5 py-0.5 text-[11px] font-semibold text-[#1B4DB3]">
                  {k}: {v}
                </span>
              ))}
            </div>
            {preview.errors.length > 0 && (
              <ul className="text-[11px] text-amber-800 list-disc pl-4 space-y-0.5">
                {preview.errors.slice(0, 8).map((e) => (
                  <li key={e}>{e}</li>
                ))}
                {preview.errors.length > 8 && <li>…and {preview.errors.length - 8} more</li>}
              </ul>
            )}
            {mode === "replace" && (
              <p className="text-[11px] font-semibold text-rose-700">
                All current products will be removed. Existing documents keep the product names; stock batches of removed products are deleted.
              </p>
            )}
          </div>
        )}
        {result && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            Added {result.added} products{result.skipped ? `, skipped ${result.skipped} already present` : ""}
            {result.removed ? `, removed ${result.removed} old products` : ""}.
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <Button variant="outline" size="sm" onClick={onClose}>
            {result ? "Close" : "Cancel"}
          </Button>
          {!result &&
            (preview ? (
              <Button size="sm" variant={mode === "replace" ? "danger" : "primary"} isLoading={busy} onClick={() => send(false)} disabled={!preview.total}>
                {mode === "replace" ? `Replace with ${preview.total} products` : `Import ${preview.total} products`}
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
