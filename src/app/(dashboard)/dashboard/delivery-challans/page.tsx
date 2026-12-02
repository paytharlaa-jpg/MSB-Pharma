"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  Truck,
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
  User,
  Phone,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";

interface ChallanItem {
  id?: string;
  productId: string | null;
  description?: string;
  batchId?: string | null;
  product?: { name: string; sku: string };
  batch?: { batchNumber: string } | null;
  quantity: number;
  unit: string;
}

interface DeliveryChallan {
  id: string;
  challanNumber: string;
  customerId: string;
  invoiceId: string | null;
  invoice?: { id: string; invoiceNumber: string; grandTotal: number } | null;
  customer: { id: string; name: string; phone: string | null; email: string | null; address: string | null };
  deliveryDate: string;
  deliveryAddress: string | null;
  dispatchDetails: string | null;
  vehicleNumber: string | null;
  driverName: string | null;
  driverPhone: string | null;
  transporterName: string | null;
  lrNumber: string | null;
  status: string;
  notes: string | null;
  createdAt: string;
  items: ChallanItem[];
}

interface InvoiceOption {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  customerId: string | null;
  customerName: string;
  customerAddress: string | null;
  shipToSameAsBilling: boolean;
  shipToAddress: string | null;
  vehicleNumber: string | null;
  grandTotal: number;
  items: { productId: string | null; description: string | null; batchNumber: string | null; quantity: number; unit: string }[];
}

export default function DeliveryChallansPage() {
  const [challans, setChallans] = useState<DeliveryChallan[]>([]);
  const [customers, setCustomers] = useState<Array<{ id: string; name: string; address?: string }>>([]);
  const [products, setProducts] = useState<Array<{ id: string; name: string; sku: string; unitOfMeasurement: string; isActive?: boolean }>>([]);
  const [batches, setBatches] = useState<Array<{ id: string; batchNumber: string; productId: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editChallan, setEditChallan] = useState<DeliveryChallan | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [challanToDelete, setChallanToDelete] = useState<DeliveryChallan | null>(null);

  // Form states
  const [customerId, setCustomerId] = useState("");
  // Tax invoice this dispatch is against (optional)
  const [invoiceId, setInvoiceId] = useState("");
  const [invoices, setInvoices] = useState<InvoiceOption[]>([]);
  const [deliveryDate, setDeliveryDate] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [driverName, setDriverName] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [transporterName, setTransporterName] = useState("");
  const [lrNumber, setLrNumber] = useState("");
  const [dispatchDetails, setDispatchDetails] = useState("Direct Surface Transport");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<
    Array<{ productId: string; description: string; batchId: string; quantity: number; unit: string }>
  >([]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchChallans = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/delivery-challans");
      const json = await res.json();
      if (json.success) setChallans(json.challans);

      const custRes = await fetch("/api/customers");
      const custJson = await custRes.json();
      if (custJson.success) setCustomers(custJson.customers);

      const prodRes = await fetch("/api/products");
      const prodJson = await prodRes.json();
      if (prodJson.success) setProducts(prodJson.products);

      const billRes = await fetch("/api/invoices");
      const billJson = await billRes.json();
      if (billJson.success) setInvoices(billJson.invoices || []);

      const invRes = await fetch("/api/inventory");
      const invJson = await invRes.json();
      if (invJson.success) setBatches(invJson.batches || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchChallans();
  }, [fetchChallans]);

  const openCreateModal = () => {
    setEditChallan(null);
    setInvoiceId("");
    const firstCust = customers[0];
    setCustomerId(firstCust?.id || "");
    setDeliveryAddress(firstCust?.address || "");
    setDeliveryDate(new Date().toISOString().split("T")[0]);
    setVehicleNumber("");
    setDriverName("");
    setDriverPhone("");
    setTransporterName("");
    setLrNumber("");
    setDispatchDetails("Direct Surface Transport");
    setNotes("");

    if (products.length > 0) {
      const prod = products[0];
      const matchBatch = batches.find((b) => b.productId === prod.id);
      setItems([
        {
          productId: prod.id,
          description: prod.name,
          batchId: matchBatch?.id || "",
          quantity: 25,
          unit: prod.unitOfMeasurement || "KG",
        },
      ]);
    } else {
      setItems([]);
    }
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (dc: DeliveryChallan) => {
    setEditChallan(dc);
    setCustomerId(dc.customerId);
    setInvoiceId(dc.invoiceId || "");
    setDeliveryAddress(dc.deliveryAddress || "");
    setDeliveryDate(new Date(dc.deliveryDate).toISOString().split("T")[0]);
    setVehicleNumber(dc.vehicleNumber || "");
    setDriverName(dc.driverName || "");
    setDriverPhone(dc.driverPhone || "");
    setTransporterName(dc.transporterName || "");
    setLrNumber(dc.lrNumber || "");
    setDispatchDetails(dc.dispatchDetails || "Direct Surface Transport");
    setNotes(dc.notes || "");
    setItems(
      dc.items.map((it) => ({
        productId: it.productId || "",
        description: it.description || it.product?.name || "",
        batchId: it.batchId || "",
        quantity: it.quantity,
        unit: it.unit || "KG",
      }))
    );
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleAddItem = () => {
    if (products.length === 0) return;
    const prod = products[0];
    const matchBatch = batches.find((b) => b.productId === prod.id);
    setItems([
      ...items,
      {
        productId: prod.id,
        description: prod.name,
        batchId: matchBatch?.id || "",
        quantity: 10,
        unit: prod.unitOfMeasurement || "KG",
      },
    ]);
  };

  const handlePickInvoice = (id: string) => {
    setInvoiceId(id);
    const inv = invoices.find((i) => i.id === id);
    if (!inv) return;
    // Invoice linked to a customer record, or (older invoices) only the customer's name
    const byNameCustomer = customers.find((c) => c.name.trim().toLowerCase() === (inv.customerName || "").trim().toLowerCase());
    const custId = inv.customerId || byNameCustomer?.id;
    if (custId) setCustomerId(custId);
    const addr = !inv.shipToSameAsBilling && inv.shipToAddress ? inv.shipToAddress : inv.customerAddress;
    if (addr) setDeliveryAddress(addr);
    if (inv.vehicleNumber) setVehicleNumber(inv.vehicleNumber);
    // Active products win over switched-off ones with the same name
    const byName = new Map([...products].sort((a, b) => Number(a.isActive !== false) - Number(b.isActive !== false)).map((p) => [p.name.toLowerCase(), p]));
    setItems(
      inv.items.map((it) => {
        const prod = (it.productId && products.find((p) => p.id === it.productId)) || byName.get((it.description || "").trim().toLowerCase());
        const batch = prod && it.batchNumber ? batches.find((b) => b.productId === prod.id && b.batchNumber === it.batchNumber) : undefined;
        return {
          productId: prod?.id || "",
          description: it.description || prod?.name || "",
          batchId: batch?.id || "",
          quantity: it.quantity,
          unit: it.unit || prod?.unitOfMeasurement || "KG",
        };
      })
    );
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
        const matchBatch = batches.find((b) => b.productId === prod.id);
        updated[index].batchId = matchBatch?.id || "";
      }
    }
    setItems(updated);
  };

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
      const url = editChallan ? `/api/delivery-challans/${editChallan.id}` : "/api/delivery-challans";
      const method = editChallan ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          invoiceId,
          deliveryDate,
          deliveryAddress,
          vehicleNumber,
          driverName,
          driverPhone,
          transporterName,
          lrNumber,
          dispatchDetails,
          notes,
          items,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save delivery challan");

      setSuccessMsg(editChallan ? "Delivery Challan updated successfully" : "Delivery Challan issued successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
      setModalOpen(false);
      fetchChallans();
    } catch (err: any) {
      setErrorMsg(err.message || "An error occurred");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (dc: DeliveryChallan, newStatus: string) => {
    try {
      const res = await fetch(`/api/delivery-challans/${dc.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) fetchChallans();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDelete = async () => {
    if (!challanToDelete) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/delivery-challans/${challanToDelete.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete challan");

      setSuccessMsg("Delivery Challan deleted successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
      setDeleteModalOpen(false);
      setChallanToDelete(null);
      fetchChallans();
    } catch (err: any) {
      alert(err.message || "Failed to delete challan");
    } finally {
      setSubmitting(false);
    }
  };

  const filteredChallans = useMemo(() => {
    return challans.filter((dc) => {
      const matchesSearch =
        dc.challanNumber.toLowerCase().includes(search.toLowerCase()) ||
        dc.customer.name.toLowerCase().includes(search.toLowerCase()) ||
        (dc.invoice?.invoiceNumber || "").toLowerCase().includes(search.toLowerCase()) ||
        (dc.vehicleNumber && dc.vehicleNumber.toLowerCase().includes(search.toLowerCase())) ||
        (dc.driverName && dc.driverName.toLowerCase().includes(search.toLowerCase()));
      const matchesStatus = statusFilter === "ALL" || dc.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [challans, search, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Delivery Challans & Dispatch</h1>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-[#00488F]">
              {challans.length} Challans
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Transport dispatch slips, driver & vehicle details, batch allocation, and transit documentation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchChallans} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
          <Button variant="primary" size="sm" onClick={openCreateModal}>
            <Plus className="w-3.5 h-3.5" />
            <span>Create Delivery Challan</span>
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
            placeholder="Search by Challan, Customer, Vehicle, Driver..."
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
            <option value="DISPATCHED">Dispatched</option>
            <option value="DELIVERED">Delivered</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Table Card */}
      <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400">Loading delivery challans...</div>
        ) : filteredChallans.length === 0 ? (
          <div className="p-12">
            <EmptyState
              icon={Truck}
              title="No delivery challans found"
              description="Click 'Create Delivery Challan' to issue dispatch documentation for outgoing consignments."
              actionLabel="Create Challan"
              onAction={openCreateModal}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">Challan No & Date</th>
                  <th className="py-3 px-4">Consignee Customer</th>
                  <th className="py-3 px-4">Vehicle & Driver Details</th>
                  <th className="py-3 px-4 text-center">Items Dispatched</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredChallans.map((dc) => (
                  <tr key={dc.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-[#00488F]">{dc.challanNumber}</div>
                      {dc.invoice && <div className="text-[10px] font-semibold text-emerald-700">Invoice {dc.invoice.invoiceNumber}</div>}
                      <div className="text-[10px] text-slate-400">
                        {new Date(dc.deliveryDate).toLocaleDateString("en-IN")}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{dc.customer.name}</div>
                      {dc.deliveryAddress && (
                        <div className="text-[10px] text-slate-400 truncate max-w-xs">{dc.deliveryAddress}</div>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">
                        {dc.vehicleNumber ? `Veh: ${dc.vehicleNumber}` : "No Vehicle"}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {dc.driverName ? `Driver: ${dc.driverName} ${dc.driverPhone ? `(${dc.driverPhone})` : ""}` : "No Driver Info"}
                      </div>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium">
                        {dc.items.length} Product Line(s)
                      </span>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <select
                        value={dc.status}
                        onChange={(e) => handleStatusChange(dc, e.target.value)}
                        className="text-[11px] font-semibold rounded px-2 py-0.5 border border-slate-200 bg-white"
                      >
                        <option value="DRAFT">Draft</option>
                        <option value="DISPATCHED">Dispatched</option>
                        <option value="DELIVERED">Delivered</option>
                        <option value="CANCELLED">Cancelled</option>
                      </select>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <a
                          href={`/api/delivery-challans/${dc.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                          title="Download Delivery Challan PDF"
                          className="p-1 rounded text-slate-400 hover:text-[#00488F] hover:bg-blue-50"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>

                        <button
                          onClick={() => openEditModal(dc)}
                          title="Edit Delivery Challan & Driver Details"
                          className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => {
                            setChallanToDelete(dc);
                            setDeleteModalOpen(true);
                          }}
                          title="Delete Challan"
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

      {/* Add / Edit Delivery Challan Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editChallan ? `Edit Delivery Challan: ${editChallan.challanNumber}` : "Create Delivery Challan"}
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
                label="Against Tax Invoice (optional: fills customer, address and items)"
                value={invoiceId}
                onChange={(e) => handlePickInvoice(e.target.value)}
                options={[
                  { label: "Not linked to an invoice", value: "" },
                  ...invoices
                    .filter((i) => !customerId || !i.customerId || i.customerId === customerId || i.id === invoiceId)
                    .map((i) => ({
                      label: `${i.invoiceNumber} | ${i.customerName} | Rs. ${Number(i.grandTotal || 0).toLocaleString("en-IN")}`,
                      value: i.id,
                    })),
                ]}
              />
            </div>
            <div className="sm:col-span-2">
              <Select
                label="Customer / Consignee *"
                value={customerId}
                onChange={(e) => {
                  setCustomerId(e.target.value);
                  const linked = invoices.find((i) => i.id === invoiceId);
                  if (linked?.customerId && linked.customerId !== e.target.value) setInvoiceId("");
                  const cust = customers.find((c) => c.id === e.target.value);
                  if (cust?.address) setDeliveryAddress(cust.address);
                }}
                options={customers.map((c) => ({ label: c.name, value: c.id }))}
                required
              />
            </div>

            <Input
              label="Delivery / Dispatch Date *"
              type="date"
              value={deliveryDate}
              onChange={(e) => setDeliveryDate(e.target.value)}
              required
            />

            <Input
              label="Vehicle Registration Number *"
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value)}
              placeholder="e.g. TS 08 UB 4512"
              required
            />

            <Input
              label="Driver Name"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              placeholder="e.g. Ramesh Reddy"
            />

            <Input
              label="Driver Contact Phone"
              value={driverPhone}
              onChange={(e) => setDriverPhone(e.target.value)}
              placeholder="+91 98480 12345"
            />

            <Input
              label="Transporter Name"
              value={transporterName}
              onChange={(e) => setTransporterName(e.target.value)}
              placeholder="e.g. VRL Logistics / Dedicated Truck"
            />

            <Input
              label="LR / Docket Number"
              value={lrNumber}
              onChange={(e) => setLrNumber(e.target.value)}
              placeholder="e.g. HYD-LR-88902"
            />

            <div className="sm:col-span-2">
              <Input
                label="Delivery Destination Address"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Consignee warehouse or facility address"
              />
            </div>
          </div>

          {/* Line Items Editor */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800 uppercase text-[10px] tracking-wider">
                Dispatched Line Items
              </span>
              <Button type="button" size="sm" variant="outline" onClick={handleAddItem}>
                <Plus className="w-3 h-3" /> Add Item Line
              </Button>
            </div>

            {items.length === 0 ? (
              <p className="text-slate-400 italic py-2">Click &apos;Add Item Line&apos; to dispatch materials.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {items.map((item, idx) => {
                  const productBatches = batches.filter((b) => b.productId === item.productId);

                  return (
                    <div key={idx} className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="flex-1">
                        <select
                          value={item.productId}
                          onChange={(e) => handleItemChange(idx, "productId", e.target.value)}
                          className="w-full text-xs rounded border border-slate-300 p-1.5 bg-white"
                        >
                          {!item.productId && <option value="">{item.description || "Select product"} (not in product master)</option>}
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.sku})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="w-36">
                        <select
                          value={item.batchId}
                          onChange={(e) => handleItemChange(idx, "batchId", e.target.value)}
                          className="w-full text-xs rounded border border-slate-300 p-1.5 bg-white font-mono"
                        >
                          <option value="">No Batch</option>
                          {productBatches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.batchNumber}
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

                      <span className="text-[11px] text-slate-500 w-8">{item.unit || "KG"}</span>

                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <Textarea
            label="Dispatch Instructions / Remarks"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Special handling instructions, temperature requirements..."
          />

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={submitting}>
              {editChallan ? "Update Delivery Challan" : "Issue & Dispatch Challan"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Challan Modal */}
      {deleteModalOpen && challanToDelete && (
        <Modal
          isOpen={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          title="Delete Delivery Challan"
        >
          <div className="space-y-3 text-xs">
            <p className="text-slate-700">
              Are you sure you want to delete delivery challan{" "}
              <strong className="text-slate-900">{challanToDelete.challanNumber}</strong>?
            </p>
            <p className="text-slate-500 text-[11px]">
              This action cannot be undone. Historical dispatch records will be removed.
            </p>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="outline" size="sm" onClick={() => setDeleteModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={handleDelete} isLoading={submitting}>
                Delete Challan
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
