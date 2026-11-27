"use client";

import React, { useState } from "react";
import { Upload, Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { BulkUploadModal } from "./BulkUploadModal";

/** Bulk upload (anyone who can edit) + full master download (Super Admin only). */
export function PartyTools({ kind, onChanged, canEdit, isSuperAdmin }: { kind: "customer" | "supplier"; onChanged: () => void; canEdit: boolean; isSuperAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const base = kind === "customer" ? "/api/customers" : "/api/suppliers";
  const label = kind === "customer" ? "customers" : "suppliers";
  return (
    <>
      {canEdit && (
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <Upload className="w-3.5 h-3.5" />
          <span>Bulk Upload</span>
        </Button>
      )}
      {isSuperAdmin && (
        <a
          href={`${base}/export`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
        >
          <Download className="w-3.5 h-3.5" />
          Download Master
        </a>
      )}
      {open && (
        <BulkUploadModal
          title={`Bulk ${kind === "customer" ? "Customer" : "Supplier"} Upload`}
          description={`Upload ${label} from Excel / CSV. Names already in the master are skipped.`}
          endpoint={`${base}/import`}
          templateHref={`${base}/template`}
          itemLabel={label}
          sampleLabel={(r) => String(r.name || "")}
          onClose={() => setOpen(false)}
          onDone={onChanged}
        />
      )}
    </>
  );
}

/** Location / extra fields block used inside the customer & supplier forms. */
export function PartyExtraFields({
  kind,
  value,
  onChange,
}: {
  kind: "customer" | "supplier";
  value: { city: string; state: string; country: string; salesPerson?: string; drugLicenceNo?: string };
  onChange: (patch: Partial<{ city: string; state: string; country: string; salesPerson: string; drugLicenceNo: string }>) => void;
}) {
  const input = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#00488F]/20 focus:border-[#00488F]";
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <label className="block text-xs font-semibold text-slate-700">
        City / Location
        <input className={`${input} mt-1`} value={value.city} onChange={(e) => onChange({ city: e.target.value })} placeholder="e.g. Hyderabad" />
      </label>
      <label className="block text-xs font-semibold text-slate-700">
        State
        <input className={`${input} mt-1`} value={value.state} onChange={(e) => onChange({ state: e.target.value })} placeholder="e.g. Telangana" />
      </label>
      <label className="block text-xs font-semibold text-slate-700">
        Country *
        <input className={`${input} mt-1`} value={value.country} onChange={(e) => onChange({ country: e.target.value })} required />
      </label>
      {kind === "customer" ? (
        <label className="block text-xs font-semibold text-slate-700">
          Sales Person
          <input className={`${input} mt-1`} value={value.salesPerson || ""} onChange={(e) => onChange({ salesPerson: e.target.value })} placeholder="Handling salesperson" />
        </label>
      ) : (
        <label className="block text-xs font-semibold text-slate-700">
          Drug / Mfg Licence No.
          <input className={`${input} mt-1`} value={value.drugLicenceNo || ""} onChange={(e) => onChange({ drugLicenceNo: e.target.value })} />
        </label>
      )}
    </div>
  );
}
