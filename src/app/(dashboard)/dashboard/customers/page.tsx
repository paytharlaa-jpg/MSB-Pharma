"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
  Ban,
  Unlock,
  Building,
  Phone,
  Mail,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { PartyTools, PartyExtraFields } from "@/components/dashboard/PartyTools";
import { useCurrentUser } from "@/components/dashboard/useCurrentUser";

interface Customer {
  id: string;
  name: string;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  gstin: string | null;
  pan: string | null;
  notes: string | null;
  city: string | null;
  state: string | null;
  country: string;
  salesPerson: string | null;
  isBlocked: boolean;
  blockReason: string | null;
  createdAt: string;
  _count: {
    quotations: number;
    invoices: number;
    deliveryChallans: number;
  };
}

export default function CustomersPage() {
  const { canEdit, isSuperAdmin } = useCurrentUser();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editCustomer, setEditCustomer] = useState<Customer | null>(null);
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [customerToBlock, setCustomerToBlock] = useState<Customer | null>(null);
  const [blockReasonInput, setBlockReasonInput] = useState("");
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);

  // Form
  const [formData, setFormData] = useState({
    name: "",
    contactPerson: "",
    email: "",
    phone: "",
    address: "",
    gstin: "",
    pan: "",
    notes: "",
    city: "",
    state: "",
    country: "India",
    salesPerson: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/customers");
      const json = await res.json();
      if (json.success) {
        setCustomers(json.customers);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const openCreateModal = () => {
    setEditCustomer(null);
    setFormData({
      name: "",
      contactPerson: "",
      email: "",
      phone: "",
      address: "",
      gstin: "",
      pan: "",
      notes: "",
      city: "",
      state: "",
      country: "India",
      salesPerson: "",
    });
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (c: Customer) => {
    setEditCustomer(c);
    setFormData({
      name: c.name,
      contactPerson: c.contactPerson || "",
      email: c.email || "",
      phone: c.phone || "",
      address: c.address || "",
      gstin: c.gstin || "",
      pan: c.pan || "",
      notes: c.notes || "",
      city: c.city || "",
      state: c.state || "",
      country: c.country || "India",
      salesPerson: c.salesPerson || "",
    });
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setErrorMsg("Customer/Company name is required");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const url = editCustomer ? `/api/customers/${editCustomer.id}` : "/api/customers";
      const method = editCustomer ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save customer");

      setSuccessMsg(editCustomer ? "Customer details updated" : "Customer registered successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
      setModalOpen(false);
      fetchCustomers();
    } catch (err: any) {
      setErrorMsg(err.message || "An error occurred");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleBlock = async () => {
    if (!customerToBlock) return;
    setSubmitting(true);
    try {
      const willBlock = !customerToBlock.isBlocked;
      const res = await fetch(`/api/customers/${customerToBlock.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toggleBlock: willBlock,
          blockReason: blockReasonInput,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update block status");

      setSuccessMsg(json.message);
      setTimeout(() => setSuccessMsg(null), 3000);
      setBlockModalOpen(false);
      setCustomerToBlock(null);
      fetchCustomers();
    } catch (err: any) {
      alert(err.message || "Failed to toggle block status");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!customerToDelete) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/customers/${customerToDelete.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete customer");

      setSuccessMsg(json.message || "Customer removed successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
      setDeleteModalOpen(false);
      setCustomerToDelete(null);
      fetchCustomers();
    } catch (err: any) {
      alert(err.message || "Failed to delete customer");
    } finally {
      setSubmitting(false);
    }
  };

  const filteredCustomers = useMemo(() => {
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(search.toLowerCase()) ||
        (c.contactPerson && c.contactPerson.toLowerCase().includes(search.toLowerCase())) ||
        (c.gstin && c.gstin.toLowerCase().includes(search.toLowerCase())) ||
        (c.phone && c.phone.includes(search))
    );
  }, [customers, search]);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Customer Management</h1>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-[#00488F]">
              {customers.length} Accounts
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Client directory, statutory GSTIN records, ledger transactions, and temporary commercial blocking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchCustomers} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
          <PartyTools kind="customer" onChanged={fetchCustomers} canEdit={canEdit} isSuperAdmin={isSuperAdmin} />
          <Button variant="primary" size="sm" onClick={openCreateModal}>
            <Plus className="w-3.5 h-3.5" />
            <span>Add New Customer</span>
          </Button>
        </div>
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

      {/* Search Bar */}
      <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by Company Name, GSTIN, Contact..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#00488F]/20 focus:border-[#00488F]"
          />
        </div>
      </div>

      {/* Table Card */}
      <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400">Loading customers directory...</div>
        ) : filteredCustomers.length === 0 ? (
          <div className="p-12">
            <EmptyState
              icon={Users}
              title="No customer records found"
              description="Click 'Add New Customer' to register a buyer account."
              actionLabel="Add Customer"
              onAction={openCreateModal}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">Company / Buyer Name</th>
                  <th className="py-3 px-4">Contact Person & Phone</th>
                  <th className="py-3 px-4">GSTIN / Tax ID</th>
                  <th className="py-3 px-4 text-center">Transactions</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredCustomers.map((c) => (
                  <tr
                    key={c.id}
                    className={`hover:bg-slate-50/60 transition-colors ${
                      c.isBlocked ? "bg-rose-50/20" : ""
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{c.name}</div>
                      {(c.city || c.state || (c.country && c.country !== "India")) && (
                        <div className="text-[11px] font-medium text-[#1b4db3]">
                          {[c.city, c.state, c.country].filter(Boolean).join(", ")}
                          {c.salesPerson ? ` · Sales: ${c.salesPerson}` : ""}
                        </div>
                      )}
                      {c.address && (
                        <div className="text-[11px] text-slate-400 truncate max-w-xs">{c.address}</div>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      <div className="text-slate-800 font-medium">{c.contactPerson || "N/A"}</div>
                      <div className="text-[11px] text-slate-500">{c.phone || c.email || "No phone/email"}</div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-mono text-[11px] text-slate-700 font-semibold">
                        {c.gstin || "UNREGISTERED"}
                      </div>
                      {c.pan && <div className="text-[10px] text-slate-400">PAN: {c.pan}</div>}
                    </td>

                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5 text-[10px]">
                        <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-medium">
                          {c._count.quotations} Quotes
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                          {c._count.invoices} Invoices
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-center">
                      {c.isBlocked ? (
                        <div className="inline-flex flex-col items-center">
                          <StatusBadge status="BLOCKED" />
                          {c.blockReason && (
                            <span className="text-[9px] text-rose-600 mt-0.5 truncate max-w-[120px]" title={c.blockReason}>
                              {c.blockReason}
                            </span>
                          )}
                        </div>
                      ) : (
                        <StatusBadge status="ACTIVE" />
                      )}
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => openEditModal(c)}
                          title="Edit Customer Details"
                          className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => {
                            setCustomerToBlock(c);
                            setBlockReasonInput(c.blockReason || "");
                            setBlockModalOpen(true);
                          }}
                          title={c.isBlocked ? "Unblock Customer" : "Block Customer Temporarily"}
                          className={`p-1 rounded ${
                            c.isBlocked
                              ? "text-emerald-600 hover:bg-emerald-50"
                              : "text-amber-600 hover:bg-amber-50"
                          }`}
                        >
                          {c.isBlocked ? <Unlock className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                        </button>

                        <button
                          onClick={() => {
                            setCustomerToDelete(c);
                            setDeleteModalOpen(true);
                          }}
                          title="Delete / Archive Customer"
                          className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Customer Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editCustomer ? `Edit Customer: ${editCustomer.name}` : "Register New Customer"}
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <Input
            label="Company / Customer Name *"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder="e.g. Dr. Reddy's Laboratories Ltd"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Contact Person"
              value={formData.contactPerson}
              onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
              placeholder="e.g. Mr. Rajesh Kumar"
            />

            <Input
              label="Contact Phone"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              placeholder="+91 9876543210"
            />

            <Input
              label="Email Address"
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              placeholder="procurement@company.com"
            />

            <Input
              label="GSTIN Number"
              value={formData.gstin}
              onChange={(e) => setFormData({ ...formData, gstin: e.target.value })}
              placeholder="36AAAAA0000A1Z5"
            />
          </div>

          <Input
            label="PAN Number"
            value={formData.pan}
            onChange={(e) => setFormData({ ...formData, pan: e.target.value })}
            placeholder="AAAAA0000A"
          />

          <Textarea
            label="Billing & Delivery Address"
            value={formData.address}
            onChange={(e) => setFormData({ ...formData, address: e.target.value })}
            rows={2}
            placeholder="Plot / Street, Industrial Area, City, State, PIN"
          />

          <PartyExtraFields
            kind="customer"
            value={formData}
            onChange={(patch) => setFormData({ ...formData, ...patch })}
          />

          <Textarea
            label="Internal Notes / Commercial Terms"
            value={formData.notes}
            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            rows={2}
            placeholder="Credit limit, agreed payment period, special instructions..."
          />

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={submitting}>
              {editCustomer ? "Save Changes" : "Register Customer"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Block / Unblock Modal */}
      {blockModalOpen && customerToBlock && (
        <Modal
          isOpen={blockModalOpen}
          onClose={() => setBlockModalOpen(false)}
          title={customerToBlock.isBlocked ? "Unblock Customer Account" : "Block Customer Account"}
        >
          <div className="space-y-4 text-xs">
            <p className="text-slate-700">
              {customerToBlock.isBlocked
                ? `Are you sure you want to restore and unblock commercial operations for ${customerToBlock.name}?`
                : `Are you sure you want to temporarily block ${customerToBlock.name}? While blocked, staff will not be permitted to issue new quotations or tax invoices to this account.`}
            </p>

            {!customerToBlock.isBlocked && (
              <Input
                label="Reason for Blocking *"
                value={blockReasonInput}
                onChange={(e) => setBlockReasonInput(e.target.value)}
                placeholder="e.g. Overdue payment balance, KYC verification pending"
                required
              />
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="outline" size="sm" onClick={() => setBlockModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant={customerToBlock.isBlocked ? "primary" : "danger"}
                size="sm"
                onClick={handleToggleBlock}
                isLoading={submitting}
              >
                {customerToBlock.isBlocked ? "Confirm Unblock" : "Confirm Temporary Block"}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete / Archive Modal */}
      {deleteModalOpen && customerToDelete && (
        <Modal
          isOpen={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          title="Delete / Archive Customer"
        >
          <div className="space-y-3 text-xs">
            <p className="text-slate-700">
              Are you sure you want to remove <strong className="text-slate-900">{customerToDelete.name}</strong>?
            </p>
            <p className="text-slate-500 text-[11px]">
              If this customer has historical invoices, quotations, or challans, they will be safely archived and blocked to protect financial records.
            </p>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="outline" size="sm" onClick={() => setDeleteModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={handleDelete} isLoading={submitting}>
                Confirm Removal
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
