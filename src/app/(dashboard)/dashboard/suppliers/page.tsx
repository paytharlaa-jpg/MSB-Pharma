"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  Truck,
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
  FileCheck2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { PartyTools, PartyExtraFields } from "@/components/dashboard/PartyTools";
import { useCurrentUser } from "@/components/dashboard/useCurrentUser";

interface Supplier {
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
  drugLicenceNo: string | null;
  isBlocked: boolean;
  blockReason: string | null;
  createdAt: string;
  _count: {
    purchaseOrders: number;
    goodsReceiptNotes: number;
    batches: number;
  };
}

export default function SuppliersPage() {
  const { canEdit, isSuperAdmin } = useCurrentUser();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editSupplier, setEditSupplier] = useState<Supplier | null>(null);
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [supplierToBlock, setSupplierToBlock] = useState<Supplier | null>(null);
  const [blockReasonInput, setBlockReasonInput] = useState("");
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [supplierToDelete, setSupplierToDelete] = useState<Supplier | null>(null);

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
    drugLicenceNo: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchSuppliers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/suppliers");
      const json = await res.json();
      if (json.success) {
        setSuppliers(json.suppliers);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSuppliers();
  }, [fetchSuppliers]);

  const openCreateModal = () => {
    setEditSupplier(null);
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
      drugLicenceNo: "",
    });
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (s: Supplier) => {
    setEditSupplier(s);
    setFormData({
      name: s.name,
      contactPerson: s.contactPerson || "",
      email: s.email || "",
      phone: s.phone || "",
      address: s.address || "",
      gstin: s.gstin || "",
      pan: s.pan || "",
      notes: s.notes || "",
      city: s.city || "",
      state: s.state || "",
      country: s.country || "India",
      drugLicenceNo: s.drugLicenceNo || "",
    });
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setErrorMsg("Supplier/Manufacturer name is required");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const url = editSupplier ? `/api/suppliers/${editSupplier.id}` : "/api/suppliers";
      const method = editSupplier ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save supplier");

      setSuccessMsg(editSupplier ? "Supplier details updated" : "Supplier registered successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
      setModalOpen(false);
      fetchSuppliers();
    } catch (err: any) {
      setErrorMsg(err.message || "An error occurred");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleBlock = async () => {
    if (!supplierToBlock) return;
    setSubmitting(true);
    try {
      const willBlock = !supplierToBlock.isBlocked;
      const res = await fetch(`/api/suppliers/${supplierToBlock.id}`, {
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
      setSupplierToBlock(null);
      fetchSuppliers();
    } catch (err: any) {
      alert(err.message || "Failed to toggle block status");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!supplierToDelete) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/suppliers/${supplierToDelete.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete supplier");

      setSuccessMsg(json.message || "Supplier removed successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
      setDeleteModalOpen(false);
      setSupplierToDelete(null);
      fetchSuppliers();
    } catch (err: any) {
      alert(err.message || "Failed to delete supplier");
    } finally {
      setSubmitting(false);
    }
  };

  const filteredSuppliers = useMemo(() => {
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(search.toLowerCase()) ||
        (s.contactPerson && s.contactPerson.toLowerCase().includes(search.toLowerCase())) ||
        (s.gstin && s.gstin.toLowerCase().includes(search.toLowerCase())) ||
        (s.phone && s.phone.includes(search))
    );
  }, [suppliers, search]);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Suppliers & Manufacturers</h1>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-[#00488F]">
              {suppliers.length} Vendors
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Vendor qualification records, GMP compliance status, procurement contacts, and temporary vendor blocking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchSuppliers} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
          <PartyTools kind="supplier" onChanged={fetchSuppliers} canEdit={canEdit} isSuperAdmin={isSuperAdmin} />
          <Button variant="primary" size="sm" onClick={openCreateModal}>
            <Plus className="w-3.5 h-3.5" />
            <span>Add New Supplier</span>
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
            placeholder="Search by Supplier Name, GSTIN, Contact..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#00488F]/20 focus:border-[#00488F]"
          />
        </div>
      </div>

      {/* Table Card */}
      <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400">Loading suppliers directory...</div>
        ) : filteredSuppliers.length === 0 ? (
          <div className="p-12">
            <EmptyState
              icon={Truck}
              title="No supplier records found"
              description="Click 'Add New Supplier' to register a manufacturing partner."
              actionLabel="Add Supplier"
              onAction={openCreateModal}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">Manufacturer / Vendor Name</th>
                  <th className="py-3 px-4">Contact Person & Phone</th>
                  <th className="py-3 px-4">GSTIN / Tax ID</th>
                  <th className="py-3 px-4 text-center">Transactions</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredSuppliers.map((s) => (
                  <tr
                    key={s.id}
                    className={`hover:bg-slate-50/60 transition-colors ${
                      s.isBlocked ? "bg-rose-50/20" : ""
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{s.name}</div>
                      {(s.city || s.state || (s.country && s.country !== "India")) && (
                        <div className="text-[11px] font-medium text-[#1b4db3]">
                          {[s.city, s.state, s.country].filter(Boolean).join(", ")}
                        </div>
                      )}
                      {s.address && (
                        <div className="text-[11px] text-slate-400 truncate max-w-xs">{s.address}</div>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      <div className="text-slate-800 font-medium">{s.contactPerson || "N/A"}</div>
                      <div className="text-[11px] text-slate-500">{s.phone || s.email || "No phone/email"}</div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-mono text-[11px] text-slate-700 font-semibold">
                        {s.gstin || "UNREGISTERED"}
                      </div>
                      {s.pan && <div className="text-[10px] text-slate-400">PAN: {s.pan}</div>}
                    </td>

                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5 text-[10px]">
                        <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-medium">
                          {s._count.purchaseOrders} POs
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                          {s._count.goodsReceiptNotes} GRNs
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-center">
                      {s.isBlocked ? (
                        <div className="inline-flex flex-col items-center">
                          <StatusBadge status="BLOCKED" />
                          {s.blockReason && (
                            <span className="text-[9px] text-rose-600 mt-0.5 truncate max-w-[120px]" title={s.blockReason}>
                              {s.blockReason}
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
                          onClick={() => openEditModal(s)}
                          title="Edit Supplier Details"
                          className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => {
                            setSupplierToBlock(s);
                            setBlockReasonInput(s.blockReason || "");
                            setBlockModalOpen(true);
                          }}
                          title={s.isBlocked ? "Unblock Supplier" : "Block Supplier Temporarily"}
                          className={`p-1 rounded ${
                            s.isBlocked
                              ? "text-emerald-600 hover:bg-emerald-50"
                              : "text-amber-600 hover:bg-amber-50"
                          }`}
                        >
                          {s.isBlocked ? <Unlock className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                        </button>

                        <button
                          onClick={() => {
                            setSupplierToDelete(s);
                            setDeleteModalOpen(true);
                          }}
                          title="Delete / Archive Supplier"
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

      {/* Add / Edit Supplier Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editSupplier ? `Edit Supplier: ${editSupplier.name}` : "Register New Supplier / Manufacturer"}
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <Input
            label="Manufacturer / Vendor Name *"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder="e.g. Aarti Drugs Ltd"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Contact Person"
              value={formData.contactPerson}
              onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
              placeholder="e.g. Mr. Sharma"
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
              placeholder="sales@vendor.com"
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
            label="Factory / Registered Office Address"
            value={formData.address}
            onChange={(e) => setFormData({ ...formData, address: e.target.value })}
            rows={2}
            placeholder="Plant / Warehouse, Industrial Estate, City, State, PIN"
          />

          <PartyExtraFields
            kind="supplier"
            value={formData}
            onChange={(patch) => setFormData({ ...formData, ...patch })}
          />

          <Textarea
            label="Quality Certifications & Audit Notes"
            value={formData.notes}
            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            rows={2}
            placeholder="WHO-GMP certified, EU-GMP, ISO 9001:2015, audit date..."
          />

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={submitting}>
              {editSupplier ? "Save Changes" : "Register Supplier"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Block / Unblock Modal */}
      {blockModalOpen && supplierToBlock && (
        <Modal
          isOpen={blockModalOpen}
          onClose={() => setBlockModalOpen(false)}
          title={supplierToBlock.isBlocked ? "Unblock Supplier" : "Block Supplier Account"}
        >
          <div className="space-y-4 text-xs">
            <p className="text-slate-700">
              {supplierToBlock.isBlocked
                ? `Are you sure you want to restore and unblock procurement operations for ${supplierToBlock.name}?`
                : `Are you sure you want to temporarily block ${supplierToBlock.name}? While blocked, staff will be restricted from issuing new purchase orders to this vendor.`}
            </p>

            {!supplierToBlock.isBlocked && (
              <Input
                label="Reason for Blocking *"
                value={blockReasonInput}
                onChange={(e) => setBlockReasonInput(e.target.value)}
                placeholder="e.g. Quality audit failure, COA non-compliance"
                required
              />
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="outline" size="sm" onClick={() => setBlockModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant={supplierToBlock.isBlocked ? "primary" : "danger"}
                size="sm"
                onClick={handleToggleBlock}
                isLoading={submitting}
              >
                {supplierToBlock.isBlocked ? "Confirm Unblock" : "Confirm Temporary Block"}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete / Archive Modal */}
      {deleteModalOpen && supplierToDelete && (
        <Modal
          isOpen={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          title="Delete / Archive Supplier"
        >
          <div className="space-y-3 text-xs">
            <p className="text-slate-700">
              Are you sure you want to remove <strong className="text-slate-900">{supplierToDelete.name}</strong>?
            </p>
            <p className="text-slate-500 text-[11px]">
              If this supplier has historical purchase orders, GRNs, or material batches, they will be safely archived and blocked to protect pharmaceutical traceability.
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
