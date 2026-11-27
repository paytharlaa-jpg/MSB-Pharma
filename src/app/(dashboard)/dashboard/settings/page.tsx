"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Users, Building2, Plus, Pencil, KeyRound, UserMinus, Trash2, Search, AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CompanyProfileForm } from "@/components/dashboard/CompanyProfileForm";
import { useCurrentUser } from "@/components/dashboard/useCurrentUser";
import { ALL_MODULES, DEFAULT_ROLE_MODULES, ROLE_OPTIONS } from "@/lib/permissions";

interface Employee {
  id: string;
  name: string;
  email: string;
  role: string;
  designation: string | null;
  allowedModules: string | null;
  isActive: boolean;
  createdAt: string;
  phone: string | null;
  alternatePhone: string | null;
  address: string | null;
  aadhaarNumber: string | null;
  panNumber: string | null;
  bankName: string | null;
  bankAccountNo: string | null;
  bankBranch: string | null;
  bankIfsc: string | null;
  joiningDate: string | null;
  lastWorkingDate: string | null;
  formerEmail: string | null;
}

const PROFILE_BLANK = {
  phone: "",
  alternatePhone: "",
  address: "",
  aadhaarNumber: "",
  panNumber: "",
  bankName: "",
  bankAccountNo: "",
  bankBranch: "",
  bankIfsc: "",
  joiningDate: "",
  lastWorkingDate: "",
};
type Profile = typeof PROFILE_BLANK;

const d10 = (v: string | null) => (v ? v.slice(0, 10) : "");
const fmt = (v: string | null) => (v ? new Date(v).toLocaleDateString("en-IN") : "-");
const mask = (v: string | null, keep = 4) => (v ? `${"X".repeat(Math.max(0, v.length - keep))}${v.slice(-keep)}` : "-");
const roleLabel = (r: string) => ROLE_OPTIONS.find((o) => o.value === r)?.label.split(" (")[0] ?? r;

function ProfileFields({ value, onChange }: { value: Profile; onChange: (p: Profile) => void }) {
  const set = (k: keyof Profile, v: string) => onChange({ ...value, [k]: v });
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Input label="Contact Number" value={value.phone} onChange={(e) => set("phone", e.target.value)} />
        <Input label="Alternate Number" value={value.alternatePhone} onChange={(e) => set("alternatePhone", e.target.value)} />
        <Input label="Aadhaar Number" value={value.aadhaarNumber} onChange={(e) => set("aadhaarNumber", e.target.value.replace(/\D/g, "").slice(0, 12))} placeholder="12 digits" />
      </div>
      <Textarea label="Address" value={value.address} onChange={(e) => set("address", e.target.value)} rows={2} />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Input label="PAN" value={value.panNumber} maxLength={10} onChange={(e) => set("panNumber", e.target.value.toUpperCase())} placeholder="ABCDE1234F" />
        <Input label="Bank Name" value={value.bankName} onChange={(e) => set("bankName", e.target.value)} />
        <Input label="Branch" value={value.bankBranch} onChange={(e) => set("bankBranch", e.target.value)} />
        <Input label="Bank A/c No." value={value.bankAccountNo} onChange={(e) => set("bankAccountNo", e.target.value)} />
        <Input label="IFSC Code" value={value.bankIfsc} maxLength={11} onChange={(e) => set("bankIfsc", e.target.value.toUpperCase())} />
        <div />
        <Input label="Joining Date" type="date" value={value.joiningDate} onChange={(e) => set("joiningDate", e.target.value)} />
        <Input label="Last Working Date" type="date" value={value.lastWorkingDate} onChange={(e) => set("lastWorkingDate", e.target.value)} />
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { user: me } = useCurrentUser();
  if (me && me.role !== "SUPER_ADMIN") {
    return (
      <div className="max-w-xl mx-auto mt-10 p-6 rounded-xl border border-amber-200 bg-amber-50 text-amber-900">
        <h2 className="text-lg font-bold">Only the Super Admin can manage employees</h2>
        <p className="text-sm mt-2">
          You are signed in as <b>{me.name}</b> ({me.email}). Employee details, screen access and company settings can only be changed by the
          Super Admin. Sign out and sign in with the admin account to make changes.
        </p>
      </div>
    );
  }
  return <SettingsAdmin />;
}

function SettingsAdmin() {
  const [tab, setTab] = useState<"employees" | "company">("employees");
  const [users, setUsers] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showLeft, setShowLeft] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // add / edit
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "SALES", designation: "", allowedModules: [] as string[], isActive: true });
  const [profile, setProfile] = useState<Profile>(PROFILE_BLANK);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // password / handover / delete
  const [pwUser, setPwUser] = useState<Employee | null>(null);
  const [newPw, setNewPw] = useState("");
  const [leaver, setLeaver] = useState<Employee | null>(null);
  const [lwd, setLwd] = useState(new Date().toISOString().slice(0, 10));
  const [withSuccessor, setWithSuccessor] = useState(true);
  const [successor, setSuccessor] = useState({ name: "", password: "", designation: "" });
  const [successorProfile, setSuccessorProfile] = useState<Profile>(PROFILE_BLANK);
  const [delUser, setDelUser] = useState<Employee | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const j = await (await fetch("/api/admin/users")).json();
      if (j.success) setUsers(j.users);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => showLeft || !u.formerEmail)
      .filter((u) => !q || [u.name, u.email, u.formerEmail, u.phone, u.designation, u.role].some((v) => (v || "").toLowerCase().includes(q)));
  }, [users, search, showLeft]);

  const flash = (ok: boolean, text: string) => {
    setNotice({ ok, text });
    setTimeout(() => setNotice(null), 4000);
  };

  const openAdd = () => {
    setEditing(null);
    setForm({ name: "", email: "", password: "", role: "SALES", designation: "", allowedModules: DEFAULT_ROLE_MODULES.SALES, isActive: true });
    setProfile({ ...PROFILE_BLANK, joiningDate: new Date().toISOString().slice(0, 10) });
    setFormError(null);
    setEditOpen(true);
  };
  const openEdit = (u: Employee) => {
    setEditing(u);
    let mods: string[] = [];
    try {
      mods = u.allowedModules ? JSON.parse(u.allowedModules) : DEFAULT_ROLE_MODULES[u.role] || [];
    } catch {
      mods = DEFAULT_ROLE_MODULES[u.role] || [];
    }
    setForm({ name: u.name, email: u.email, password: "", role: u.role, designation: u.designation || "", allowedModules: mods, isActive: u.isActive });
    setProfile({
      phone: u.phone || "",
      alternatePhone: u.alternatePhone || "",
      address: u.address || "",
      aadhaarNumber: u.aadhaarNumber || "",
      panNumber: u.panNumber || "",
      bankName: u.bankName || "",
      bankAccountNo: u.bankAccountNo || "",
      bankBranch: u.bankBranch || "",
      bankIfsc: u.bankIfsc || "",
      joiningDate: d10(u.joiningDate),
      lastWorkingDate: d10(u.lastWorkingDate),
    });
    setFormError(null);
    setEditOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    // Same checks as the server, so the reason is shown before sending
    if (profile.aadhaarNumber && profile.aadhaarNumber.length !== 12) return setFormError("Aadhaar number must have 12 digits (or leave it empty)");
    if (profile.panNumber && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(profile.panNumber)) return setFormError("PAN must look like ABCDE1234F (or leave it empty)");
    if (profile.bankIfsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(profile.bankIfsc)) return setFormError("IFSC must look like HDFC0001234 (or leave it empty)");
    if (form.role !== "SUPER_ADMIN" && form.allowedModules.length === 0) return setFormError("Tick at least one screen this person can open");
    setSaving(true);
    try {
      const res = await fetch(editing ? `/api/admin/users/${editing.id}` : "/api/admin/users", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, ...profile }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(res.status === 403 ? "you are not signed in as the Super Admin. Sign out and sign in with the admin account." : j.error || "Failed to save");
      setEditOpen(false);
      flash(true, editing ? "Employee updated" : "Employee added");
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const action = async (url: string, init: RequestInit, done: string, close: () => void) => {
    setBusy(true);
    setDialogError(null);
    try {
      const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Request failed");
      close();
      flash(true, done);
      load();
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  const modulesFor = form.role === "SUPER_ADMIN" ? [] : ALL_MODULES.filter((m) => !m.adminOnly);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Employees &amp; Settings</h1>
          <p className="text-xs text-slate-500 mt-1">Staff accounts, role groups and screen access, employee records, and company details used on documents.</p>
        </div>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {[
            ["employees", "Employees", Users],
            ["company", "Company Profile", Building2],
          ].map(([k, label, Icon]) => {
            const I = Icon as React.ElementType;
            return (
              <button
                key={k as string}
                onClick={() => setTab(k as "employees" | "company")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${tab === k ? "bg-white text-[#1B4DB3] shadow-sm" : "text-slate-600"}`}
              >
                <I className="w-3.5 h-3.5" />
                {label as string}
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div className={`p-3 rounded-lg text-xs flex items-center gap-2 ${notice.ok ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-rose-50 text-rose-700 border border-rose-200"}`}>
          {notice.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {notice.text}
        </div>
      )}

      {tab === "company" ? (
        <CompanyProfileForm />
      ) : (
        <>
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, phone, role…"
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4DB3]/20"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={showLeft} onChange={(e) => setShowLeft(e.target.checked)} />
              Show employees who left
            </label>
            <Button variant="outline" size="sm" onClick={load} isLoading={loading}>
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </Button>
            <Button size="sm" onClick={openAdd}>
              <Plus className="w-3.5 h-3.5" /> Add Employee
            </Button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-3">Employee</th>
                  <th className="py-3 px-3">Login Email</th>
                  <th className="py-3 px-3">Role / Designation</th>
                  <th className="py-3 px-3">Contact</th>
                  <th className="py-3 px-3">Aadhaar</th>
                  <th className="py-3 px-3">Joined</th>
                  <th className="py-3 px-3">Last Day</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shown.map((u) => (
                  <tr key={u.id} className={u.formerEmail || !u.isActive ? "bg-slate-50/70 text-slate-500" : "hover:bg-slate-50/60"}>
                    <td className="py-3 px-3 font-semibold text-slate-900">{u.name}</td>
                    <td className="py-3 px-3">
                      {u.formerEmail ? (
                        <span title="Email handed over to a successor">
                          {u.formerEmail} <span className="text-[10px] text-amber-700">(handed over)</span>
                        </span>
                      ) : (
                        u.email
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-semibold">{roleLabel(u.role)}</span>
                      {u.designation && <span className="block text-[11px] text-slate-500">{u.designation}</span>}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">{u.phone || "-"}</td>
                    <td className="py-3 px-3 font-mono">{mask(u.aadhaarNumber)}</td>
                    <td className="py-3 px-3 whitespace-nowrap">{fmt(u.joiningDate)}</td>
                    <td className="py-3 px-3 whitespace-nowrap">{fmt(u.lastWorkingDate)}</td>
                    <td className="py-3 px-3">
                      <StatusBadge status={u.formerEmail ? "CLOSED" : u.isActive ? "ACTIVE" : "INACTIVE"} />
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex justify-end gap-1">
                        <button title="Edit" onClick={() => openEdit(u)} className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {!u.formerEmail && (
                          <>
                            <button
                              title="Reset password"
                              onClick={() => {
                                setPwUser(u);
                                setNewPw("");
                                setDialogError(null);
                              }}
                              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                            {u.isActive && u.role !== "SUPER_ADMIN" && (
                              <button
                                title="Employee left / hand over email"
                                onClick={() => {
                                  setLeaver(u);
                                  setLwd(new Date().toISOString().slice(0, 10));
                                  setWithSuccessor(true);
                                  setSuccessor({ name: "", password: "", designation: u.designation || "" });
                                  setSuccessorProfile({ ...PROFILE_BLANK, joiningDate: new Date().toISOString().slice(0, 10) });
                                  setDialogError(null);
                                }}
                                className="p-1.5 rounded-md text-amber-600 hover:bg-amber-50"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                        {u.role !== "SUPER_ADMIN" && (
                          <button
                            title="Delete"
                            onClick={() => {
                              setDelUser(u);
                              setDialogError(null);
                            }}
                            className="p-1.5 rounded-md text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!shown.length && (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-slate-400">
                      {loading ? "Loading…" : "No employees match."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-500">
            Aadhaar is masked in the list; open Edit to see full details. When someone leaves, use the leave button to record the last working date and hand their login email to the new employee.
          </p>
        </>
      )}

      {/* Add / Edit employee */}
      {editOpen && (
        <Modal isOpen onClose={() => setEditOpen(false)} title={editing ? `Edit Employee: ${editing.name}` : "Add Employee"} maxWidth="2xl">
          <form onSubmit={save} className="space-y-5">
            {formError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {formError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input label="Full Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              <Input label="Login Email *" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
              {!editing && <Input label="Temporary Password *" type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} />}
              <Select
                label="Staff Role Group *"
                value={form.role}
                onChange={(e) =>
                  // Keep screens already ticked; add the new role's defaults
                  setForm({ ...form, role: e.target.value, allowedModules: Array.from(new Set([...form.allowedModules, ...(DEFAULT_ROLE_MODULES[e.target.value] || ["dashboard"])])) })
                }
                options={ROLE_OPTIONS}
              />
              <Input label="Designation" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} placeholder="e.g. Purchase Executive" />
              {editing && (
                <label className="flex items-end gap-2 pb-2 text-xs font-semibold text-slate-700">
                  <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                  Login active
                </label>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 p-4">
              <p className="text-xs font-bold text-[#1B4DB3] mb-3">Employee details</p>
              <ProfileFields value={profile} onChange={setProfile} />
            </div>

            {form.role !== "SUPER_ADMIN" && (
              <div className="rounded-lg border border-slate-200 p-4">
                <p className="text-xs font-bold text-[#1B4DB3]">Screens this person can open</p>
                <p className="text-[11px] text-slate-500 mb-3">
                  {form.role === "OTHER" ? "View-only: they can open the ticked screens but cannot add, edit or delete anything." : "Pre-filled from the role; adjust if needed."}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {modulesFor.map((m) => (
                    <label key={m.key} className="flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={form.allowedModules.includes(m.key)}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            allowedModules: e.target.checked ? [...form.allowedModules, m.key] : form.allowedModules.filter((k) => k !== m.key),
                          })
                        }
                      />
                      {m.label}
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
              {formError && (
                <span className="mr-auto flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                  <AlertCircle className="w-4 h-4 shrink-0" /> Not saved: {formError}
                </span>
              )}
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={saving}>
                {editing ? "Save Changes" : "Add Employee"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Reset password */}
      {pwUser && (
        <Modal isOpen onClose={() => setPwUser(null)} title={`Reset password: ${pwUser.name}`} maxWidth="sm">
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              action(`/api/admin/users/${pwUser.id}/reset-password`, { method: "POST", body: JSON.stringify({ newPassword: newPw, password: newPw }) }, "Password reset", () => setPwUser(null));
            }}
          >
            {dialogError && <p className="text-xs text-rose-600">{dialogError}</p>}
            <Input label="New Password *" value={newPw} onChange={(e) => setNewPw(e.target.value)} minLength={8} required />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPwUser(null)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={busy}>
                Reset Password
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Leave / handover */}
      {leaver && (
        <Modal isOpen onClose={() => setLeaver(null)} title={`${leaver.name} is leaving`} description="Records the last working date and stops their login. Their past work stays under their name." maxWidth="xl">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              action(
                `/api/admin/users/${leaver.id}/handover`,
                {
                  method: "POST",
                  body: JSON.stringify({
                    lastWorkingDate: lwd,
                    successor: withSuccessor ? { ...successor, ...successorProfile } : undefined,
                  }),
                },
                withSuccessor ? `${leaver.email} now belongs to ${successor.name}` : `${leaver.name} marked as left`,
                () => setLeaver(null)
              );
            }}
          >
            {dialogError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {dialogError}
              </div>
            )}
            <Input label="Last Working Date *" type="date" value={lwd} onChange={(e) => setLwd(e.target.value)} required />
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <input type="checkbox" checked={withSuccessor} onChange={(e) => setWithSuccessor(e.target.checked)} />
              Hand over the login email <span className="font-mono text-[#1B4DB3]">{leaver.email}</span> to a new employee
            </label>
            {withSuccessor && (
              <div className="rounded-lg border border-slate-200 p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input label="New Employee Name *" value={successor.name} onChange={(e) => setSuccessor({ ...successor, name: e.target.value })} required />
                  <Input label="Temporary Password *" value={successor.password} onChange={(e) => setSuccessor({ ...successor, password: e.target.value })} minLength={8} required />
                  <Input label="Designation" value={successor.designation} onChange={(e) => setSuccessor({ ...successor, designation: e.target.value })} />
                </div>
                <ProfileFields value={successorProfile} onChange={setSuccessorProfile} />
                <p className="text-[11px] text-slate-500">The new employee gets the same role and screens as {leaver.name}. Joining date is required.</p>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button type="button" variant="outline" onClick={() => setLeaver(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" isLoading={busy}>
                {withSuccessor ? "Confirm & Hand Over" : "Mark as Left"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete */}
      {delUser && (
        <Modal isOpen onClose={() => setDelUser(null)} title={`Delete ${delUser.name}?`} maxWidth="sm">
          <div className="space-y-3 text-sm">
            <p className="text-slate-600">If this employee has records (quotations, invoices, POs…), the account is deactivated instead of deleted so history is kept.</p>
            {dialogError && <p className="text-xs text-rose-600">{dialogError}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDelUser(null)}>
                Cancel
              </Button>
              <Button variant="danger" isLoading={busy} onClick={() => action(`/api/admin/users/${delUser.id}`, { method: "DELETE" }, "Employee removed", () => setDelUser(null))}>
                Delete
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
