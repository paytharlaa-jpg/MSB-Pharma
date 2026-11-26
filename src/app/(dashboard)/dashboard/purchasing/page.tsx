"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  ShoppingCart,
  Plus,
  Pencil,
  Trash2,
  Download,
  Search,
  Filter,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
  Eye,
  FileText,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";

interface PoItem {
  id?: string;
  productId: string;
  product?: { name: string; sku: string; unitOfMeasurement: string };
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
}

interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  supplier: { id: string; name: string; phone: string | null; email: string | null; gstin: string | null };
  orderDate: string;
  expectedDeliveryDate: string | null;
  status: string;
  paymentTerms: string | null;
  notes: string | null;
  totalAmount: number;
  createdAt: string;
  items: PoItem[];
  goodsReceiptNotes: Array<{ id: string; grnNumber: string; status: string }>;
}

export default function PurchasingPage() {
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Array<{ id: string; name: string; isBlocked?: boolean }>>([]);
  const [products, setProducts] = useState<Array<{ id: string; name: string; sku: string; unitOfMeasurement: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editPo, setEditPo] = useState<PurchaseOrder | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [poToDelete, setPoToDelete] = useState<PurchaseOrder | null>(null);

  // Form states
  const [supplierId, setSupplierId] = useState("");
  const [orderDate, setOrderDate] = useState("");
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("30 Days from receipt");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<
    Array<{ productId: string; quantity: number; unitPrice: number; unit: string }>
  >([]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchPOs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/purchasing");
      const json = await res.json();
      if (json.success) setPurchaseOrders(json.purchaseOrders);

      const suppRes = await fetch("/api/suppliers");
      const suppJson = await suppRes.json();
      if (suppJson.success) setSuppliers(suppJson.suppliers);

      const prodRes = await fetch("/api/products");
      const prodJson = await prodRes.json();
      if (prodJson.success) setProducts(prodJson.products);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPOs();
  }, [fetchPOs]);

  const openCreateModal = () => {
    setEditPo(null);
    setSupplierId(suppliers.filter((s) => !s.isBlocked)[0]?.id || "");
    setOrderDate(new Date().toISOString().split("T")[0]);
    setExpectedDeliveryDate("");
    setPaymentTerms("30 Days from receipt");
    setNotes("");
    if (products.length > 0) {
      setItems([
        {
          productId: products[0].id,
          quantity: 25,
          unitPrice: 1200,
          unit: products[0].unitOfMeasurement || "KG",
        },
      ]);
    } else {
      setItems([]);
    }
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (po: PurchaseOrder) => {
    setEditPo(po);
    setSupplierId(po.supplierId);
    setOrderDate(new Date(po.orderDate).toISOString().split("T")[0]);
    setExpectedDeliveryDate(
      po.expectedDeliveryDate ? new Date(po.expectedDeliveryDate).toISOString().split("T")[0] : ""
    );
    setPaymentTerms(po.paymentTerms || "30 Days from receipt");
    setNotes(po.notes || "");
    setItems(
      po.items.map((it) => ({
        productId: it.productId,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        unit: it.unit || "KG",
      }))
    );
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleAddItem = () => {
    if (products.length === 0) return;
    setItems([
      ...items,
      {
        productId: products[0].id,
        quantity: 10,
        unitPrice: 1000,
        unit: products[0].unitOfMeasurement || "KG",
      },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleItemChange = (index: number, field: string, value: string | number) => {
    const updated = [...items];
    (updated[index] as any)[field] = value;
    if (field === "productId") {
      const p = products.find((prod) => prod.id === value);
      if (p) updated[index].unit = p.unitOfMeasurement || "KG";
    }
    setItems(updated);
  };

  const totalCalculated = items.reduce(
    (sum, it) => sum + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0),
    0
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) {
      setErrorMsg("Please select a supplier");
      return;
    }
    if (items.length === 0) {
      setErrorMsg("Please add at least one line item");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const url = editPo ? `/api/purchasing/${editPo.id}` : "/api/purchasing";
      const method = editPo ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId,
          orderDate,
          expectedDeliveryDate: expectedDeliveryDate || null,
          paymentTerms,
          notes,
          items,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save purchase order");

      setSuccessMsg(editPo ? "Purchase Order updated successfully" : "Purchase Order issued successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
      setModalOpen(false);
      fetchPOs();
    } catch (err: any) {
      setErrorMsg(err.message || "An error occurred");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (po: PurchaseOrder, newStatus: string) => {
    try {
      const res = await fetch(`/api/purchasing/${po.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) fetchPOs();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDelete = async () => {
    if (!poToDelete) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/purchasing/${poToDelete.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete purchase order");

      setSuccessMsg("Purchase order deleted successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
      setDeleteModalOpen(false);
      setPoToDelete(null);
      fetchPOs();
    } catch (err: any) {
      alert(err.message || "Failed to delete PO");
    } finally {
      setSubmitting(false);
    }
  };

  const filteredPOs = useMemo(() => {
    return purchaseOrders.filter((po) => {
      const matchesSearch =
        po.poNumber.toLowerCase().includes(search.toLowerCase()) ||
        po.supplier.name.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = statusFilter === "ALL" || po.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [purchaseOrders, search, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Purchase Orders (PO)</h1>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-[#00488F]">
              {purchaseOrders.length} Orders
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Procurement order drafting, material line items, supplier pricing, and official PDF documents.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchPOs} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
          <Button variant="primary" size="sm" onClick={openCreateModal}>
            <Plus className="w-3.5 h-3.5" />
            <span>Create Purchase Order</span>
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

      {/* Filters Bar */}
      <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by PO Number, Supplier..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#00488F]/20 focus:border-[#00488F]"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-hidden focus:border-[#00488F]"
          >
            <option value="ALL">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="ISSUED">Issued</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Table Card */}
      <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400">Loading purchase orders...</div>
        ) : filteredPOs.length === 0 ? (
          <div className="p-12">
            <EmptyState
              icon={ShoppingCart}
              title="No purchase orders found"
              description="Click 'Create Purchase Order' to draft procurement orders for raw materials and APIs."
              actionLabel="Create PO"
              onAction={openCreateModal}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">PO Number & Date</th>
                  <th className="py-3 px-4">Supplier / Vendor</th>
                  <th className="py-3 px-4">Items Summary</th>
                  <th className="py-3 px-4 text-right">Order Amount</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredPOs.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-[#00488F]">{po.poNumber}</div>
                      <div className="text-[10px] text-slate-400">
                        {new Date(po.orderDate).toLocaleDateString("en-IN")}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{po.supplier.name}</div>
                      <div className="text-[10px] text-slate-400">GSTIN: {po.supplier.gstin || "N/A"}</div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="text-slate-800 font-medium">
                        {po.items.length} line item(s)
                      </div>
                      <div className="text-[10px] text-slate-400 truncate max-w-xs">
                        {po.items.map((i) => i.product?.name).filter(Boolean).join(", ")}
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right font-bold text-slate-900">
                      ₹{po.totalAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </td>

                    <td className="py-3 px-4 text-center">
                      <select
                        value={po.status}
                        onChange={(e) => handleStatusChange(po, e.target.value)}
                        className="text-[11px] font-semibold rounded px-2 py-0.5 border border-slate-200 bg-white"
                      >
                        <option value="DRAFT">Draft</option>
                        <option value="ISSUED">Issued</option>
                        <option value="COMPLETED">Completed</option>
                        <option value="CANCELLED">Cancelled</option>
                      </select>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <a
                          href={`/api/purchasing/${po.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                          title="Download PO Document"
                          className="p-1 rounded text-slate-400 hover:text-[#00488F] hover:bg-blue-50"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>

                        <button
                          onClick={() => openEditModal(po)}
                          title="Edit PO"
                          className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => {
                            setPoToDelete(po);
                            setDeleteModalOpen(true);
                          }}
                          title="Delete PO"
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

      {/* Add / Edit PO Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editPo ? `Edit Purchase Order: ${editPo.poNumber}` : "Create Purchase Order"}
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <Select
                label="Supplier / Vendor *"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                options={suppliers.map((s) => ({
                  label: `${s.name}${s.isBlocked ? " (BLOCKED)" : ""}`,
                  value: s.id,
                }))}
                required
              />
            </div>

            <Input
              label="Order Date *"
              type="date"
              value={orderDate}
              onChange={(e) => setOrderDate(e.target.value)}
              required
            />

            <Input
              label="Expected Delivery Date"
              type="date"
              value={expectedDeliveryDate}
              onChange={(e) => setExpectedDeliveryDate(e.target.value)}
            />

            <div className="sm:col-span-2">
              <Input
                label="Payment Terms"
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                placeholder="e.g. 30 Days from receipt / Advance"
              />
            </div>
          </div>

          {/* Line Items Editor */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800 uppercase text-[10px] tracking-wider">
                Product Line Items
              </span>
              <Button type="button" size="sm" variant="outline" onClick={handleAddItem}>
                <Plus className="w-3 h-3" /> Add Item
              </Button>
            </div>

            {items.length === 0 ? (
              <p className="text-slate-400 italic py-2">Click &apos;Add Item&apos; to add line items.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {items.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="flex-1">
                      <select
                        value={item.productId}
                        onChange={(e) => handleItemChange(idx, "productId", e.target.value)}
                        className="w-full text-xs rounded border border-slate-300 p-1.5 bg-white"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.sku})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="w-20">
                      <input
                        type="number"
                        placeholder="Qty"
                        value={item.quantity}
                        onChange={(e) => handleItemChange(idx, "quantity", Number(e.target.value))}
                        className="w-full text-xs rounded border border-slate-300 p-1.5 bg-white text-right"
                      />
                    </div>

                    <div className="w-24">
                      <input
                        type="number"
                        placeholder="Price (₹)"
                        value={item.unitPrice}
                        onChange={(e) => handleItemChange(idx, "unitPrice", Number(e.target.value))}
                        className="w-full text-xs rounded border border-slate-300 p-1.5 bg-white text-right"
                      />
                    </div>

                    <div className="w-24 text-right font-bold text-slate-800">
                      ₹{((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0)).toLocaleString("en-IN")}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pricing Totals Box */}
          {items.length > 0 && (
            <div className="p-3 rounded-lg bg-slate-100 flex justify-end text-xs">
              <div>
                <span className="text-slate-500 mr-2">Total Order Value:</span>
                <span className="text-sm font-bold text-[#00488F]">
                  ₹{totalCalculated.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          )}

          <Textarea
            label="Internal Notes / Shipping Instructions"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Packaging requirements, delivery hours, batch certificate..."
          />

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={submitting}>
              {editPo ? "Update Purchase Order" : "Issue & Save Purchase Order"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete PO Modal */}
      {deleteModalOpen && poToDelete && (
        <Modal
          isOpen={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          title="Delete Purchase Order"
        >
          <div className="space-y-3 text-xs">
            <p className="text-slate-700">
              Are you sure you want to delete purchase order{" "}
              <strong className="text-slate-900">{poToDelete.poNumber}</strong>?
            </p>
            <p className="text-slate-500 text-[11px]">
              This action cannot be undone. Orders with linked Goods Receipt Notes cannot be deleted.
            </p>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="outline" size="sm" onClick={() => setDeleteModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={handleDelete} isLoading={submitting}>
                Delete PO
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
