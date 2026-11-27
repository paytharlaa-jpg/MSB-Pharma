"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { InvoiceProfile, EMPTY_PROFILE, PROFILE_FIELD_LABELS } from "@/lib/invoice-profile";

const GROUPS: { key: string; title: string; hint: string }[] = [
  { key: "Company", title: "Company details", hint: "Printed in the letterhead of every document." },
  { key: "Registrations", title: "Registrations", hint: "Leave blank until available; documents print a blank line." },
  { key: "Bank", title: "Bank details", hint: "Printed on tax invoices, proforma and export invoices." },
  { key: "Terms", title: "Terms & declarations", hint: "Default text for each document. One point per line." },
];

/** Company Profile editor (Super Admin): letterhead, registrations, bank and document terms. */
export function CompanyProfileForm({ readOnly }: { readOnly?: boolean }) {
  const [profile, setProfile] = useState<InvoiceProfile>(EMPTY_PROFILE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/company-profile")
      .then((r) => r.json())
      .then((j) => j.success && setProfile(j.profile))
      .finally(() => setLoading(false));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/company-profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to save");
      setProfile(j.profile);
      setMsg({ ok: true, text: "Company details saved. New documents will use them." });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Failed to save" });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="p-6 text-xs text-slate-500">Loading company details…</p>;

  return (
    <form onSubmit={save} className="space-y-5">
      {GROUPS.map((g) => (
        <section key={g.key} className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900">{g.title}</h2>
          <p className="text-[11px] text-slate-500 mb-4">{g.hint}</p>
          <div className={`grid gap-3 ${g.key === "Terms" ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1 sm:grid-cols-2"}`}>
            {PROFILE_FIELD_LABELS.filter((f) => f.group === g.key).map((f) => (
              <label key={f.key} className={`block ${f.key === "address" ? "sm:col-span-2" : ""}`}>
                <span className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                  {f.label}
                  {f.long && f.key !== "address" && !readOnly && (
                    <button
                      type="button"
                      onClick={() => setProfile({ ...profile, [f.key]: EMPTY_PROFILE[f.key] })}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1B4DB3] hover:underline"
                    >
                      <RotateCcw className="w-3 h-3" /> Default
                    </button>
                  )}
                </span>
                {f.long ? (
                  <textarea
                    value={profile[f.key]}
                    disabled={readOnly}
                    onChange={(e) => setProfile({ ...profile, [f.key]: e.target.value })}
                    rows={f.key === "address" ? 2 : 6}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1B4DB3]/20 focus:border-[#1B4DB3] disabled:bg-slate-50"
                  />
                ) : (
                  <input
                    value={profile[f.key]}
                    disabled={readOnly}
                    maxLength={f.max}
                    onChange={(e) => setProfile({ ...profile, [f.key]: f.upper ? e.target.value.toUpperCase() : e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B4DB3]/20 focus:border-[#1B4DB3] disabled:bg-slate-50"
                  />
                )}
              </label>
            ))}
          </div>
        </section>
      ))}
      {msg && (
        <div className={`p-3 rounded-lg text-xs flex items-center gap-2 ${msg.ok ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-rose-50 text-rose-700 border border-rose-200"}`}>
          {msg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}
      {!readOnly && (
        <div className="flex justify-end">
          <Button type="submit" isLoading={saving}>
            Save Company Details
          </Button>
        </div>
      )}
    </form>
  );
}
