"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  FileText,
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
  FileCheck2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";

interface QuotationItem {
  id?: string;
  productId: string;
  product?: { name: string; sku: string; unitOfMeasurement: string; grade: string | null };
  description: string | null;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
}

interface Quotation {
  id: string;
  quotationNumber: string;
  customerId: string;
  customer: { id: string; name: string; phone: string | null; email: string | null; gstin: string | null; isBlocked?: boolean };
  quotationDate: string;
  validUntilDate: string | null;
  status: string;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  grandTotal: number;
  terms: string | null;
  notes: string | null;
  createdAt: string;
  items: QuotationItem[];
  invoices: Array<{ id: string; invoiceNumber: string }>;
}

export default function QuotationsPage() {
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [customers, setCustomers] = useState<Array<{ id: string; name: string; isBlocked?: boolean }>>([]);
  const [products, setProducts] = useState<Array<{ id: string; name: string; sku: string; unitOfMeasurement: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editQuotation, setEditQuotation] = useState<Quotation | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [quotationToDelete, setQuotationToDelete] = useState<Quotation | null>(null);

  // Form states
  const [customerId, setCustomerId] = useState("");
  const [validDays, setValidDays] = useState(15);
  const [taxRate, setTaxRate] = useState(18);
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState(
    "1. Prices are valid for 15 days from date of issue.\n2. GST will be applicable as per prevailing statutory rates (18%).\n3. Delivery subject to stock availability and prior sale.\n4. Subject to Hyderabad jurisdiction."
  );
  const [items, setItems] = useState<
    Array<{ productId: string; description: string; quantity: number; unitPrice: number; unit: string }>
  >([]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchQuotations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/quotations");
      const json = await res.json();
      if (json.success) setQuotations(json.quotations);

      const custRes = await fetch("/api/customers");
      const custJson = await custRes.json();
      if (custJson.success) setCustomers(custJson.customers);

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
    fetchQuotations();
  }, [fetchQuotations]);

  const openCreateModal = () => {
    setEditQuotation(null);
    setCustomerId(customers.filter((c) => !c.isBlocked)[0]?.id || "");
    setValidDays(15);
    setTaxRate(18);
    setNotes("");
    setTerms(
      "1. Prices are valid for 15 days from date of issue.\n2. GST will be applicable as per prevailing statutory rates (18%).\n3. Delivery subject to stock availability and prior sale.\n4. Subject to Hyderabad jurisdiction."
    );
    if (products.length > 0) {
      setItems([
        {
          productId: products[0].id,
          description: products[0].name,
          quantity: 25,
          unitPrice: 1500,
          unit: products[0].unitOfMeasurement || "KG",
        },
      ]);
    } else {
      setItems([]);
    }
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (q: Quotation) => {
    setEditQuotation(q);
    setCustomerId(q.customerId);
    setTaxRate(q.taxRate || 18);
    setNotes(q.notes || "");
    setTerms(q.terms || "");
    setItems(
      q.items.map((it) => ({
        productId: it.productId,
        description: it.description || "",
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
        description: products[0].name,
        quantity: 10,
        unitPrice: 1200,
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
      const prod = products.find((p) => p.id === value);
      if (prod) {
        updated[index].description = prod.name;
        updated[index].unit = prod.unitOfMeasurement || "KG";
      }
    }
    setItems(updated);
  };

  const subtotalCalculated = items.reduce(
    (sum, it) => sum + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0),
    0
  );
  const taxCalculated = (subtotalCalculated * Number(taxRate || 18)) / 100;
  const grandTotalCalculated = subtotalCalculated + taxCalculated;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      setErrorMsg("Please select a customer");
      return;
    }
    if (items.length === 0) {
      setErrorMsg("Please add at least one line item");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const url = editQuotation ? `/api/quotations/${editQuotation.id}` : "/api/quotations";
      const method = editQuotation ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          validDays,
          taxRate,
          notes,
          terms,
          items,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save quotation");

      setSuccessMsg(editQuotation ? "Quotation updated successfully" : "Quotation generated successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
      setModalOpen(false);
      fetchQuotations();
    } catch (err: any) {
      setErrorMsg(err.message || "An error occurred");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (q: Quotation, newStatus: string) => {
    try {
      const res = await fetch(`/api/quotations/${q.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) fetchQuotations();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDelete = async () => {
    if (!quotationToDelete) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/quotations/${quotationToDelete.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete quotation");

      setSuccessMsg("Quotation deleted successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
      setDeleteModalOpen(false);
      setQuotationToDelete(null);
      fetchQuotations();
    } catch (err: any) {
      alert(err.message || "Failed to delete quotation");
    } finally {
      setSubmitting(false);
    }
  };

  const filteredQuotes = useMemo(() => {
    return quotations.filter((q) => {
      const matchesSearch =
        q.quotationNumber.toLowerCase().includes(search.toLowerCase()) ||
        q.customer.name.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = statusFilter === "ALL" || q.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [quotations, search, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Sales Quotations & Estimates</h1>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-[#00488F]">
              {quotations.length} Quotes
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Commercial price quotes, validity dates, GST rate calculation, and official PDF documents.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchQuotations} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
          <Button variant="primary" size="sm" onClick={openCreateModal}>
            <Plus className="w-3.5 h-3.5" />
            <span>Issue Quotation</span>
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
            placeholder="Search by Quote Number, Customer..."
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
            <option value="SENT">Sent</option>
            <option value="ACCEPTED">Accepted</option>
            <option value="REJECTED">Rejected</option>
            <option value="EXPIRED">Expired</option>
          </select>
        </div>
      </div>

      {/* Table Card */}
      <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400">Loading quotations...</div>
        ) : filteredQuotes.length === 0 ? (
          <div className="p-12">
            <EmptyState
              icon={FileText}
              title="No quotations found"
              description="Click 'Issue Quotation' to generate formal price estimates for your customers."
              actionLabel="Issue Quotation"
              onAction={openCreateModal}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">Quote Number & Date</th>
                  <th className="py-3 px-4">Customer Name</th>
                  <th className="py-3 px-4">Validity</th>
                  <th className="py-3 px-4 text-right">Quote Total</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredQuotes.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-[#00488F]">{q.quotationNumber}</div>
                      <div className="text-[10px] text-slate-400">
                        {new Date(q.quotationDate).toLocaleDateString("en-IN")}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{q.customer.name}</div>
                      <div className="text-[10px] text-slate-400">GSTIN: {q.customer.gstin || "N/A"}</div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="text-slate-700">
                        {q.validUntilDate ? new Date(q.validUntilDate).toLocaleDateString("en-IN") : "15 Days"}
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="font-bold text-slate-900">
                        ₹{q.grandTotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                      </div>
                      <div className="text-[10px] text-slate-400">Incl. {q.taxRate}% GST</div>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <select
                        value={q.status}
                        onChange={(e) => handleStatusChange(q, e.target.value)}
                        className="text-[11px] font-semibold rounded px-2 py-0.5 border border-slate-200 bg-white"
                      >
                        <option value="DRAFT">Draft</option>
                        <option value="SENT">Sent</option>
                        <option value="ACCEPTED">Accepted</option>
                        <option value="REJECTED">Rejected</option>
                        <option value="EXPIRED">Expired</option>
                      </select>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <a
                          href={`/api/quotations/${q.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                          title="Download Quotation PDF"
                          className="p-1 rounded text-slate-400 hover:text-[#00488F] hover:bg-blue-50"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>

                        <button
                          onClick={() => openEditModal(q)}
                          title="Edit Quotation"
                          className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => {
                            setQuotationToDelete(q);
                            setDeleteModalOpen(true);
                          }}
                          title="Delete Quotation"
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

      {/* Add / Edit Quotation Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editQuotation ? `Edit Quotation: ${editQuotation.quotationNumber}` : "Issue Sales Quotation"}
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
                label="Customer / Buyer *"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                options={customers.map((c) => ({
                  label: `${c.name}${c.isBlocked ? " (BLOCKED)" : ""}`,
                  value: c.id,
                }))}
                required
              />
            </div>

            <Input
              label="Validity (Days)"
              type="number"
              value={validDays}
              onChange={(e) => setValidDays(Number(e.target.value))}
            />

            <Input
              label="GST Tax Rate (%)"
              type="number"
              value={taxRate}
              onChange={(e) => setTaxRate(Number(e.target.value))}
            />
          </div>

          {/* Line Items Editor */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800 uppercase text-[10px] tracking-wider">
                Quoted Product Items
              </span>
              <Button type="button" size="sm" variant="outline" onClick={handleAddItem}>
                <Plus className="w-3 h-3" /> Add Item Line
              </Button>
            </div>

            {items.length === 0 ? (
              <p className="text-slate-400 italic py-2">Click &apos;Add Item Line&apos; to add products to quote.</p>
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

          {/* Pricing Summary */}
          {items.length > 0 && (
            <div className="p-3 rounded-lg bg-slate-100 flex flex-col items-end text-xs space-y-1">
              <div>Subtotal: ₹{subtotalCalculated.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</div>
              <div>GST ({taxRate}%): ₹{taxCalculated.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</div>
              <div className="text-sm font-bold text-[#00488F]">
                Grand Total: ₹{grandTotalCalculated.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </div>
            </div>
          )}

          <Textarea
            label="Commercial Terms & Conditions"
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
            rows={2}
          />

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={submitting}>
              {editQuotation ? "Update Quotation" : "Issue & Save Quotation"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Quotation Modal */}
      {deleteModalOpen && quotationToDelete && (
        <Modal
          isOpen={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          title="Delete Quotation"
        >
          <div className="space-y-3 text-xs">
            <p className="text-slate-700">
              Are you sure you want to delete quotation{" "}
              <strong className="text-slate-900">{quotationToDelete.quotationNumber}</strong>?
            </p>
            <p className="text-slate-500 text-[11px]">
              This action cannot be undone. Quotations that have already been converted into invoices cannot be deleted.
            </p>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="outline" size="sm" onClick={() => setDeleteModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={handleDelete} isLoading={submitting}>
                Delete Quotation
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
