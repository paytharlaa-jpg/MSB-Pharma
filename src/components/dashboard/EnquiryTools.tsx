"use client";

import React, { useEffect, useState } from "react";
import { Plus, Upload, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { Modal } from "@/components/ui/Modal";
import { ProductPicker, PickerProduct } from "@/components/ProductPicker";
import { BulkUploadModal } from "./BulkUploadModal";

const SOURCES = [
  { value: "PHONE", label: "Phone call" },
  { value: "EMAIL", label: "Email" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "WALK_IN", label: "Walk-in / visit" },
  { value: "EXHIBITION", label: "Exhibition" },
  { value: "REFERENCE", label: "Reference" },
  { value: "WEBSITE", label: "Website" },
  { value: "OTHER", label: "Other" },
];

const blank = () => ({
  date: new Date().toISOString().slice(0, 10),
  contactName: "",
  companyName: "",
  email: "",
  phone: "",
  productOfInterest: "",
  category: "",
  requestedQuantity: "",
  unit: "KG",
  source: "PHONE",
  assignedToName: "",
  message: "",
});

/** "Add Enquiry" (manual entry) and "Bulk Upload" buttons for Enquiries & Leads. */
export function EnquiryTools({ onChanged }: { onChanged: () => void }) {
  const [addOpen, setAddOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [form, setForm] = useState(blank());
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [products, setProducts] = useState<PickerProduct[]>([]);
  const [employees, setEmployees] = useState<{ id: string; name: string; designation: string | null }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!addOpen || products.length) return;
    fetch("/api/products?public=true")
      .then((r) => r.json())
      .then((j) => {
        setCategories(j.categories || []);
        setProducts(j.products || []);
      })
      .catch(() => {});
    fetch("/api/lookups?include=employees")
      .then((r) => r.json())
      .then((j) => setEmployees(j.employees || []))
      .catch(() => {});
  }, [addOpen, products.length]);

  const set = (k: keyof ReturnType<typeof blank>, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/enquiries/manual", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to add enquiry");
      setAddOpen(false);
      setForm(blank());
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add enquiry");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setBulkOpen(true)}>
        <Upload className="w-3.5 h-3.5" />
        <span>Bulk Upload</span>
      </Button>
      <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
        <Plus className="w-3.5 h-3.5" />
        <span>Add Enquiry</span>
      </Button>

      {addOpen && (
        <Modal isOpen onClose={() => setAddOpen(false)} title="Add Enquiry" description="Record an enquiry received by phone, email, WhatsApp, visit or exhibition." maxWidth="xl">
          <form onSubmit={save} className="space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input label="Enquiry Date *" type="date" value={form.date} onChange={(e) => set("date", e.target.value)} required />
              <Select label="Source *" value={form.source} onChange={(e) => set("source", e.target.value)} options={SOURCES} />
              <Select
                label="Assigned To"
                value={form.assignedToName}
                onChange={(e) => set("assignedToName", e.target.value)}
                options={[{ value: "", label: "— Not assigned —" }, ...employees.map((u) => ({ value: u.name, label: u.designation ? `${u.name} (${u.designation})` : u.name }))]}
              />
              <Input label="Contact Name *" value={form.contactName} onChange={(e) => set("contactName", e.target.value)} required />
              <Input label="Company" value={form.companyName} onChange={(e) => set("companyName", e.target.value)} />
              <Input label="Phone" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
              <Input label="Email" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
              <Select
                label="Product Category"
                value={form.category}
                onChange={(e) => {
                  set("category", e.target.value);
                  set("productOfInterest", "");
                }}
                options={[{ value: "", label: "All categories" }, ...categories.map((c) => ({ value: c.name, label: c.name }))]}
              />
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <Input label="Quantity" type="number" step="any" min="0" value={form.requestedQuantity} onChange={(e) => set("requestedQuantity", e.target.value)} />
                </div>
                <Select label="Unit" value={form.unit} onChange={(e) => set("unit", e.target.value)} options={["KG", "GM", "MG", "LTR", "MT", "NOS"].map((u) => ({ value: u, label: u }))} />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Product of Interest * <span className="font-normal text-slate-500">(active products from the Product Master)</span></label>
              <div className="mt-1.5">
                <ProductPicker
                  products={products}
                  category={form.category}
                  value={form.productOfInterest}
                  onChange={(name, prod) => {
                    set("productOfInterest", name);
                    if (prod?.category?.name && !form.category) set("category", prod.category.name);
                  }}
                  required
                  selectClassName="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  inputClassName="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
            <Textarea label="Requirement / Message" value={form.message} onChange={(e) => set("message", e.target.value)} rows={3} />
            <p className="text-[11px] text-slate-500">A phone number or an email is required.</p>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={saving}>
                Save Enquiry
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {bulkOpen && (
        <BulkUploadModal
          title="Bulk Enquiry Upload"
          description="Upload enquiries from an Excel / CSV file (template columns)."
          endpoint="/api/enquiries/import"
          templateHref="/api/enquiries/template"
          itemLabel="enquiries"
          sampleLabel={(r) => String(r.contactName || "")}
          onClose={() => setBulkOpen(false)}
          onDone={onChanged}
        />
      )}
    </>
  );
}
