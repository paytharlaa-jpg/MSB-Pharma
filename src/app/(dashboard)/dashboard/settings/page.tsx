"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Settings,
  Users,
  Shield,
  Key,
  Pencil,
  Trash2,
  Plus,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
  Building,
  Save,
  CheckSquare,
  Square,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ALL_MODULES, DEFAULT_ROLE_MODULES, parseAllowedModules } from "@/lib/permissions";

interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: string;
  designation: string | null;
  allowedModules: string | null;
  isActive: boolean;
  createdAt: string;
}

interface SiteSettingsData {
  companyName: string;
  phone: string;
  email: string;
  address: string;
  gstNumber: string;
  panNumber: string;
  bankDetails: string;
  invoiceTerms: string;
  quotationTerms: string;
  enquiryNotificationEmail: string;
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<"employees" | "company">("employees");
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [settings, setSettings] = useState<SiteSettingsData>({
    companyName: "MSB PHARMACHEM",
    phone: "+91 8008335333",
    email: "mohank9@gmail.com",
    address: "Plot No. 128, Kamala Prasanna Nagar, Allwyn Colony, Kukatpally, Hyderabad – 500072, Telangana, India",
    gstNumber: "36AAAAA0000A1Z5",
    panNumber: "AAAAA0000A",
    bankDetails: "Bank: HDFC Bank, Kukatpally Branch\nA/C No: 50200000000000\nIFSC: HDFC0000000",
    invoiceTerms: "1. Payment due within 30 days of invoice date.\n2. Goods once sold will not be taken back unless quality dispute is raised within 7 days with COA analysis.\n3. Subject to Hyderabad jurisdiction.",
    quotationTerms: "1. Prices are valid for 15 days from date of issue.\n2. GST will be applicable as per prevailing statutory rates (18%).\n3. Delivery subject to stock availability and prior sale.\n4. Subject to Hyderabad jurisdiction.",
    enquiryNotificationEmail: "mohank9@gmail.com",
  });

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // User Modals
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editUser, setEditUser] = useState<StaffUser | null>(null);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [userForPassword, setUserForPassword] = useState<StaffUser | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<StaffUser | null>(null);

  // User Form
  const [userFormData, setUserFormData] = useState({
    name: "",
    email: "",
    password: "",
    role: "SALES",
    designation: "Sales Executive",
    allowedModules: [] as string[],
    isActive: true,
  });

  const fetchUsers = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/users");
      const json = await res.json();
      if (json.success) setUsers(json.users);
    } catch (e) {
      console.error(e);
    }
  }, []);

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/settings");
      const json = await res.json();
      if (json.success && json.settings) {
        setSettings({
          companyName: json.settings.companyName || "",
          phone: json.settings.phone || "",
          email: json.settings.email || "",
          address: json.settings.address || "",
          gstNumber: json.settings.gstNumber || "",
          panNumber: json.settings.panNumber || "",
          bankDetails: json.settings.bankDetails || "",
          invoiceTerms: json.settings.invoiceTerms || "",
          quotationTerms: json.settings.quotationTerms || "",
          enquiryNotificationEmail: json.settings.enquiryNotificationEmail || "",
        });
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchUsers(), fetchSettings()]).finally(() => setLoading(false));
  }, [fetchUsers, fetchSettings]);

  const openCreateUserModal = () => {
    setEditUser(null);
    setUserFormData({
      name: "",
      email: "",
      password: "",
      role: "SALES",
      designation: "Sales Executive",
      allowedModules: DEFAULT_ROLE_MODULES.SALES,
      isActive: true,
    });
    setErrorMsg(null);
    setUserModalOpen(true);
  };

  const openEditUserModal = (u: StaffUser) => {
    setEditUser(u);
    const existingModules = parseAllowedModules(u.allowedModules) || DEFAULT_ROLE_MODULES[u.role] || [];
    setUserFormData({
      name: u.name,
      email: u.email,
      password: "",
      role: u.role,
      designation: u.designation || "",
      allowedModules: existingModules,
      isActive: u.isActive,
    });
    setErrorMsg(null);
    setUserModalOpen(true);
  };

  const toggleModule = (moduleKey: string) => {
    const current = [...userFormData.allowedModules];
    if (current.includes(moduleKey)) {
      setUserFormData({ ...userFormData, allowedModules: current.filter((k) => k !== moduleKey) });
    } else {
      setUserFormData({ ...userFormData, allowedModules: [...current, moduleKey] });
    }
  };

  const handleRoleChange = (role: string) => {
    const defaultMods = DEFAULT_ROLE_MODULES[role] || DEFAULT_ROLE_MODULES.SALES;
    let defDesignation = "Executive";
    if (role === "SALES") defDesignation = "Salesperson";
    else if (role === "INVENTORY") defDesignation = "Inventory Executive";
    else if (role === "ACCOUNTS") defDesignation = "Accounts Officer";
    else if (role === "SUPER_ADMIN") defDesignation = "System Administrator";

    setUserFormData({
      ...userFormData,
      role,
      designation: defDesignation,
      allowedModules: defaultMods,
    });
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userFormData.name.trim() || !userFormData.email.trim()) {
      setErrorMsg("Name and email are required");
      return;
    }
    if (!editUser && !userFormData.password) {
      setErrorMsg("Temporary password is required for new accounts");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const url = editUser ? `/api/admin/users/${editUser.id}` : "/api/admin/users";
      const method = editUser ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(userFormData),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save user account");

      setSuccessMsg(editUser ? "Employee account updated successfully" : "New employee registered successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
      setUserModalOpen(false);
      fetchUsers();
    } catch (err: any) {
      setErrorMsg(err.message || "An error occurred");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userForPassword || !newPasswordInput) return;

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${userForPassword.id}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword: newPasswordInput }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to reset password");

      setSuccessMsg(json.message || "Password updated successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
      setPasswordModalOpen(false);
      setUserForPassword(null);
      setNewPasswordInput("");
    } catch (err: any) {
      setErrorMsg(err.message || "An error occurred");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!userToDelete) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/users/${userToDelete.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete user account");

      setSuccessMsg(json.message || "Account processed successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
      setDeleteModalOpen(false);
      setUserToDelete(null);
      fetchUsers();
    } catch (err: any) {
      alert(err.message || "Failed to delete user");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save settings");

      setSuccessMsg("Company & system settings updated successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      alert(err.message || "Failed to update settings");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">System & Employee Settings</h1>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-[#00488F]">
              Admin Control Panel
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage staff credentials, department categories, modular access control, and corporate company settings.
          </p>
        </div>

        {activeTab === "employees" && (
          <Button variant="primary" size="sm" onClick={openCreateUserModal}>
            <Plus className="w-3.5 h-3.5" />
            <span>Add New Employee</span>
          </Button>
        )}
      </div>

      {/* Success Notification */}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)}>
            <X className="w-4 h-4 text-emerald-600" />
          </button>
        </div>
      )}

      {/* Tab Selectors */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab("employees")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "employees"
              ? "bg-[#00488F] text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Employee Account Management ({users.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("company")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "company"
              ? "bg-[#00488F] text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <Building className="w-3.5 h-3.5" />
          <span>Company & Statutory Settings</span>
        </button>
      </div>

      {/* Tab 1: Employee Accounts */}
      {activeTab === "employees" && (
        <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-400">Loading employee roster...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">Employee Name & Email</th>
                    <th className="py-3 px-4">Designation / Category</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Authorized Modules</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {users.map((u) => {
                    const mods = parseAllowedModules(u.allowedModules) || DEFAULT_ROLE_MODULES[u.role] || [];

                    return (
                      <tr key={u.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{u.name}</div>
                          <div className="text-[11px] text-slate-500 font-mono">{u.email}</div>
                        </td>

                        <td className="py-3 px-4">
                          <span className="font-medium text-slate-800">
                            {u.designation || (u.role === "SUPER_ADMIN" ? "System Administrator" : "Staff Member")}
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase ${
                              u.role === "SUPER_ADMIN"
                                ? "bg-purple-100 text-purple-800"
                                : u.role === "SALES"
                                ? "bg-blue-100 text-blue-800"
                                : u.role === "INVENTORY"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {u.role.replace("_", " ")}
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          {u.role === "SUPER_ADMIN" ? (
                            <span className="text-[11px] text-purple-700 font-semibold">
                              Full Administrative Access (All Modules)
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1 max-w-xs">
                              {mods.slice(0, 4).map((m) => (
                                <span key={m} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                                  {m}
                                </span>
                              ))}
                              {mods.length > 4 && (
                                <span className="px-1 py-0.5 text-slate-400 text-[10px]">
                                  +{mods.length - 4} more
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-center">
                          <StatusBadge status={u.isActive ? "ACTIVE" : "INACTIVE"} />
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                setUserForPassword(u);
                                setNewPasswordInput("");
                                setErrorMsg(null);
                                setPasswordModalOpen(true);
                              }}
                              title="Reset Password"
                              className="p-1 rounded text-slate-400 hover:text-amber-600 hover:bg-amber-50"
                            >
                              <Key className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={() => openEditUserModal(u)}
                              title="Edit Employee Details & Permissions"
                              className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={() => {
                                setUserToDelete(u);
                                setDeleteModalOpen(true);
                              }}
                              title="Delete Employee Account"
                              className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Company & Statutory Settings */}
      {activeTab === "company" && (
        <form onSubmit={handleSaveSettings} className="space-y-6">
          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
              Corporate Identity & Contact Information
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <Input
                label="Company Full Legal Name"
                value={settings.companyName}
                onChange={(e) => setSettings({ ...settings, companyName: e.target.value })}
                required
              />

              <Input
                label="Official Contact Phone"
                value={settings.phone}
                onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                required
              />

              <Input
                label="Official Email Address"
                type="email"
                value={settings.email}
                onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                required
              />

              <Input
                label="Enquiry Leads Notification Email"
                type="email"
                value={settings.enquiryNotificationEmail}
                onChange={(e) => setSettings({ ...settings, enquiryNotificationEmail: e.target.value })}
                placeholder="mohank9@gmail.com"
                required
              />

              <div className="sm:col-span-2">
                <Textarea
                  label="Registered Commercial Headquarters Address"
                  value={settings.address}
                  onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                  rows={2}
                  required
                />
              </div>
            </div>
          </div>

          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
              Statutory Tax Identifiers & Banking Coordinates
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <Input
                label="GSTIN Identification Number"
                value={settings.gstNumber}
                onChange={(e) => setSettings({ ...settings, gstNumber: e.target.value })}
                placeholder="36AAAAA0000A1Z5"
              />

              <Input
                label="Permanent Account Number (PAN)"
                value={settings.panNumber}
                onChange={(e) => setSettings({ ...settings, panNumber: e.target.value })}
                placeholder="AAAAA0000A"
              />

              <div className="sm:col-span-2">
                <Textarea
                  label="Official Bank Account Details (Printed on Invoices)"
                  value={settings.bankDetails}
                  onChange={(e) => setSettings({ ...settings, bankDetails: e.target.value })}
                  rows={3}
                />
              </div>
            </div>
          </div>

          <div className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
              Default Commercial Terms & Conditions
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <Textarea
                label="Tax Invoice Terms & Conditions"
                value={settings.invoiceTerms}
                onChange={(e) => setSettings({ ...settings, invoiceTerms: e.target.value })}
                rows={4}
              />

              <Textarea
                label="Quotation Terms & Conditions"
                value={settings.quotationTerms}
                onChange={(e) => setSettings({ ...settings, quotationTerms: e.target.value })}
                rows={4}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="md" isLoading={submitting}>
              <Save className="w-4 h-4" />
              <span>Save System Settings</span>
            </Button>
          </div>
        </form>
      )}

      {/* Add / Edit Employee Modal */}
      <Modal
        isOpen={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editUser ? `Edit Employee Account: ${editUser.name}` : "Add New Employee Account"}
      >
        <form onSubmit={handleSaveUser} className="space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Employee Full Name *"
              value={userFormData.name}
              onChange={(e) => setUserFormData({ ...userFormData, name: e.target.value })}
              placeholder="e.g. Anand Sharma"
              required
            />

            <Input
              label="Login Email Address *"
              type="email"
              value={userFormData.email}
              onChange={(e) => setUserFormData({ ...userFormData, email: e.target.value })}
              placeholder="employee@msbpharma.com"
              required
            />

            {!editUser && (
              <div className="sm:col-span-2">
                <Input
                  label="Temporary Password *"
                  type="password"
                  value={userFormData.password}
                  onChange={(e) => setUserFormData({ ...userFormData, password: e.target.value })}
                  placeholder="Min 6 characters"
                  required
                />
              </div>
            )}

            <Select
              label="Staff Role Group *"
              value={userFormData.role}
              onChange={(e) => handleRoleChange(e.target.value)}
              options={[
                { label: "Sales & Marketing", value: "SALES" },
                { label: "Inventory & Warehouse", value: "INVENTORY" },
                { label: "Accounts & Finance", value: "ACCOUNTS" },
                { label: "Super Administrator", value: "SUPER_ADMIN" },
              ]}
              required
            />

            <Input
              label="Employee Category / Designation *"
              value={userFormData.designation}
              onChange={(e) => setUserFormData({ ...userFormData, designation: e.target.value })}
              placeholder="e.g. Senior Salesperson, Warehouse Executive"
              required
            />
          </div>

          {/* Module Access Checkboxes */}
          {userFormData.role !== "SUPER_ADMIN" && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800 uppercase text-[10px] tracking-wider">
                  Configurable Module Access Permissions
                </span>
                <span className="text-[10px] text-slate-400">
                  {userFormData.allowedModules.length} module(s) granted
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 rounded-lg bg-slate-50 border border-slate-200">
                {ALL_MODULES.filter((m) => !m.adminOnly).map((m) => {
                  const isChecked = userFormData.allowedModules.includes(m.key);

                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => toggleModule(m.key)}
                      className={`flex items-start gap-2 p-2 rounded text-left transition-colors border ${
                        isChecked
                          ? "bg-blue-50 border-[#00488F]/30 text-[#00488F]"
                          : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {isChecked ? (
                        <CheckSquare className="w-4 h-4 text-[#00488F] shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="font-semibold text-[11px] leading-tight">{m.label}</div>
                        <div className="text-[9px] text-slate-400 leading-tight mt-0.5">
                          {m.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={userFormData.isActive}
                onChange={(e) => setUserFormData({ ...userFormData, isActive: e.target.checked })}
                className="rounded text-[#00488F] focus:ring-[#00488F]"
              />
              <span>Account Active (Enable Login)</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={() => setUserModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={submitting}>
              {editUser ? "Save Employee Changes" : "Create Employee Account"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Password Reset Modal */}
      {passwordModalOpen && userForPassword && (
        <Modal
          isOpen={passwordModalOpen}
          onClose={() => setPasswordModalOpen(false)}
          title={`Reset Password: ${userForPassword.name}`}
        >
          <form onSubmit={handleResetPassword} className="space-y-4 text-xs">
            {errorMsg && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <p className="text-slate-600">
              Set a new login password for <strong className="text-slate-900">{userForPassword.name}</strong> ({userForPassword.email}).
            </p>

            <Input
              label="New Password *"
              type="password"
              value={newPasswordInput}
              onChange={(e) => setNewPasswordInput(e.target.value)}
              placeholder="Minimum 6 characters"
              required
            />

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <Button type="button" variant="outline" size="sm" onClick={() => setPasswordModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" isLoading={submitting}>
                Update Password
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete User Modal */}
      {deleteModalOpen && userToDelete && (
        <Modal
          isOpen={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          title="Delete / Deactivate Employee Account"
        >
          <div className="space-y-3 text-xs">
            <p className="text-slate-700">
              Are you sure you want to remove employee <strong className="text-slate-900">{userToDelete.name}</strong> ({userToDelete.email})?
            </p>
            <p className="text-slate-500 text-[11px]">
              If this employee has created quotations, invoices, or audit entries, their account will be deactivated instead of deleted to preserve 21 CFR Part 11 audit records.
            </p>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="outline" size="sm" onClick={() => setDeleteModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={handleDeleteUser} isLoading={submitting}>
                Confirm Removal
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
