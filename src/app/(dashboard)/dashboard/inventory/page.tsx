"use client";

import React, { useEffect, useState, useCallback, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  PackageSearch,
  Boxes,
  Plus,
  ArrowUpDown,
  AlertTriangle,
  Search,
  Filter,
  RefreshCw,
  Clock,
  Warehouse,
  History,
  CheckCircle2,
  X,
  AlertCircle,
} from "lucide-react";
import { StockLedger, RequirementReport } from "@/components/dashboard/StockReports";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";

interface Batch {
  id: string;
  batchNumber: string;
  mfgDate: string | null;
  expiryDate: string | null;
  currentQuantity: number;
  unit: string;
  storageLocation: string;
  supplier: { id: string; name: string } | null;
  product: { id: string; name: string; sku: string; unitOfMeasurement: string };
  createdAt: string;
}

interface StockProduct {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  minimumStock: number;
  totalStock: number;
  isLowStock: boolean;
  isOutOfStock: boolean;
  batchesCount: number;
  batches: Array<any>;
}

interface StockAdjustment {
  id: string;
  type: string;
  quantityChange: number;
  quantityBefore: number;
  quantityAfter: number;
  reason: string;
  documentRef: string | null;
  createdAt: string;
  product: { id: string; name: string; sku: string };
  batch: { id: string; batchNumber: string };
  performedBy: { id: string; name: string; email: string };
}

export default function InventoryPage() {
  const [activeTab, setActiveTab] = useState<"stock" | "batches" | "adjustments" | "ledger" | "requirement">("stock");
  const [stockSummary, setStockSummary] = useState<StockProduct[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [adjustments, setAdjustments] = useState<StockAdjustment[]>([]);
  const [lowStockAlerts, setLowStockAlerts] = useState<StockProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Modals
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [selectedBatchForAdjust, setSelectedBatchForAdjust] = useState<Batch | null>(null);

  // Form states
  const [batchFormData, setBatchFormData] = useState({
    productId: "",
    batchNumber: "",
    mfgDate: "",
    expiryDate: "",
    initialQuantity: 100,
    storageLocation: "Main Warehouse - Kukatpally",
    supplierId: "",
    notes: "",
  });

  const [adjustFormData, setAdjustFormData] = useState({
    batchId: "",
    type: "INCREASE",
    quantityChange: 10,
    reason: "",
    documentRef: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchInventory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/inventory");
      const json = await res.json();
      if (json.success) {
        setStockSummary(json.stockSummary || []);
        setBatches(json.batches || []);
        setAdjustments(json.adjustments || []);
        setLowStockAlerts(json.lowStockAlerts || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInventory();
  }, [fetchInventory]);

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchFormData.productId || !batchFormData.batchNumber.trim()) {
      setErrorMsg("Please select a product and provide a batch number");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actionType: "CREATE_BATCH",
          ...batchFormData,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create batch");

      setSuccessMsg("Material batch registered and opening stock recorded successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
      setBatchModalOpen(false);
      fetchInventory();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to create batch");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustFormData.batchId || !adjustFormData.reason.trim()) {
      setErrorMsg("Please select a batch and provide an adjustment reason");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(adjustFormData),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to adjust stock");

      setSuccessMsg("Stock adjustment recorded in audit trail");
      setTimeout(() => setSuccessMsg(null), 3000);
      setAdjustModalOpen(false);
      fetchInventory();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to adjust stock");
    } finally {
      setSubmitting(false);
    }
  };

  const openAdjustModalForBatch = (b: Batch) => {
    setSelectedBatchForAdjust(b);
    setAdjustFormData({
      batchId: b.id,
      type: "INCREASE",
      quantityChange: 10,
      reason: "",
      documentRef: "",
    });
    setErrorMsg(null);
    setAdjustModalOpen(true);
  };

  // Filtered views
  const filteredProducts = useMemo(() => {
    return stockSummary.filter(
      (p) =>
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.sku.toLowerCase().includes(search.toLowerCase()) ||
        p.category.toLowerCase().includes(search.toLowerCase())
    );
  }, [stockSummary, search]);

  const filteredBatches = useMemo(() => {
    return batches.filter(
      (b) =>
        b.batchNumber.toLowerCase().includes(search.toLowerCase()) ||
        b.product.name.toLowerCase().includes(search.toLowerCase()) ||
        b.product.sku.toLowerCase().includes(search.toLowerCase()) ||
        b.storageLocation.toLowerCase().includes(search.toLowerCase())
    );
  }, [batches, search]);

  return (
    <div className="space-y-6">
      <Suspense fallback={null}>
        <TabFromUrl onTab={setActiveTab} />
      </Suspense>
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Inventory & Batch Tracking</h1>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
              Live Warehouse Sync
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time material stock balances, container batch allocations, expiry monitoring, and stock reconciliation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchInventory} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (batches.length > 0) openAdjustModalForBatch(batches[0]);
            }}
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-[#00488F]" />
            <span>Adjust Stock</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setBatchFormData({
                productId: stockSummary[0]?.id || "",
                batchNumber: `BAT-${Date.now().toString().slice(-6)}`,
                mfgDate: new Date().toISOString().split("T")[0],
                expiryDate: "",
                initialQuantity: 100,
                storageLocation: "Main Warehouse - Kukatpally",
                supplierId: "",
                notes: "",
              });
              setErrorMsg(null);
              setBatchModalOpen(true);
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Batch</span>
          </Button>
        </div>
      </div>

      {/* Low Stock Warning Banner */}
      {lowStockAlerts.length > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-3 shadow-xs">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h4 className="font-bold text-amber-800">Reorder Alert: {lowStockAlerts.length} item(s) below threshold</h4>
            <p className="text-[11px] text-amber-700 mt-0.5">
              The following materials have fallen below minimum safety stock levels:{" "}
              {lowStockAlerts.slice(0, 10).map((p) => `${p.name} (${p.totalStock} ${p.unit})`).join(", ")}
              {lowStockAlerts.length > 10 ? ` and ${lowStockAlerts.length - 10} more.` : "."}
            </p>
          </div>
        </div>
      )}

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

      {/* Tabs Row */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab("stock")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "stock"
              ? "bg-[#00488F] text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <Boxes className="w-3.5 h-3.5" />
          <span>Product Stock Overview ({stockSummary.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("batches")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "batches"
              ? "bg-[#00488F] text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <Warehouse className="w-3.5 h-3.5" />
          <span>Batches Directory ({batches.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("adjustments")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "adjustments"
              ? "bg-[#00488F] text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Stock Adjustments Audit ({adjustments.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("ledger")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "ledger"
              ? "bg-[#00488F] text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Stock Ledger</span>
        </button>

        <button
          onClick={() => setActiveTab("requirement")}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === "requirement"
              ? "bg-[#00488F] text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <PackageSearch className="w-3.5 h-3.5" />
          <span>Purchase Requirement</span>
        </button>
      </div>

      {/* Search Input */}
      {(activeTab === "stock" || activeTab === "batches") && (
        <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-between">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder={
                activeTab === "stock"
                  ? "Search stock by product, SKU, category..."
                  : "Search batches by batch no, product..."
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#00488F]/20 focus:border-[#00488F]"
            />
          </div>
        </div>
      )}

      {activeTab === "ledger" && <StockLedger />}
      {activeTab === "requirement" && <RequirementReport />}

      {/* Tab 1: Product Stock Overview */}
      {activeTab === "stock" && (
        <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-400">Loading stock balances...</div>
          ) : filteredProducts.length === 0 ? (
            <div className="p-12">
              <EmptyState
                icon={Boxes}
                title="No products found"
                description="Create products in Product Master to track warehouse inventory."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">Material / Product</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Batches</th>
                    <th className="py-3 px-4 text-right">Min Stock</th>
                    <th className="py-3 px-4 text-right">Current Available</th>
                    <th className="py-3 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {filteredProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="font-mono text-[11px] text-[#00488F]">{p.sku}</div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="text-slate-600">{p.category}</span>
                      </td>

                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium">
                          {p.batchesCount} Batch(es)
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right text-slate-500">
                        {p.minimumStock} {p.unit}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div
                          className={`font-bold text-sm ${
                            p.isOutOfStock
                              ? "text-rose-600"
                              : p.isLowStock
                              ? "text-amber-600"
                              : "text-slate-900"
                          }`}
                        >
                          {p.totalStock.toLocaleString("en-IN")} {p.unit}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-center">
                        <StatusBadge
                          status={
                            p.isOutOfStock ? "UNPAID" : p.isLowStock ? "LOW_STOCK" : "ACTIVE"
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Batches Directory */}
      {activeTab === "batches" && (
        <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-400">Loading batch records...</div>
          ) : filteredBatches.length === 0 ? (
            <div className="p-12">
              <EmptyState
                icon={Warehouse}
                title="No batches found"
                description="Click 'New Batch' or receive materials through Goods Receipt (GRN) to populate batch inventory."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">Batch Number</th>
                    <th className="py-3 px-4">Product / Material</th>
                    <th className="py-3 px-4">Storage Location</th>
                    <th className="py-3 px-4">Expiry Date</th>
                    <th className="py-3 px-4 text-right">Quantity</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {filteredBatches.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-slate-900">{b.batchNumber}</span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{b.product.name}</div>
                        <div className="font-mono text-[10px] text-slate-400">{b.product.sku}</div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="text-slate-600">{b.storageLocation}</span>
                      </td>

                      <td className="py-3 px-4">
                        <span className="text-slate-600">
                          {b.expiryDate ? new Date(b.expiryDate).toLocaleDateString("en-IN") : "N/A"}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right font-bold text-slate-900">
                        {b.currentQuantity.toLocaleString("en-IN")} {b.product.unitOfMeasurement || "KG"}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openAdjustModalForBatch(b)}
                        >
                          <ArrowUpDown className="w-3 h-3 text-[#00488F]" />
                          <span>Adjust</span>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Stock Adjustments Audit */}
      {activeTab === "adjustments" && (
        <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          {adjustments.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-400">
              No manual stock adjustments logged yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Product & Batch</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Before → After</th>
                    <th className="py-3 px-4">Reason / Reference</th>
                    <th className="py-3 px-4">Performed By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {adjustments.map((adj) => (
                    <tr key={adj.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                        {new Date(adj.createdAt).toLocaleString("en-IN")}
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{adj.product.name}</div>
                        <div className="font-mono text-[10px] text-[#00488F]">
                          Batch: {adj.batch.batchNumber}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded font-semibold text-[10px] bg-slate-100 text-slate-700 uppercase">
                          {adj.type}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <span className="text-slate-400">{adj.quantityBefore}</span>
                        <span className="mx-1">→</span>
                        <strong className="text-slate-900">{adj.quantityAfter}</strong>
                      </td>

                      <td className="py-3 px-4">
                        <div className="text-slate-800">{adj.reason}</div>
                        {adj.documentRef && (
                          <div className="text-[10px] text-slate-400">Ref: {adj.documentRef}</div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-slate-600">
                        {adj.performedBy?.name || "System"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* New Batch Modal */}
      <Modal
        isOpen={batchModalOpen}
        onClose={() => setBatchModalOpen(false)}
        title="Register New Material Batch"
      >
        <form onSubmit={handleCreateBatch} className="space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <Select
                label="Product *"
                value={batchFormData.productId}
                onChange={(e) => setBatchFormData({ ...batchFormData, productId: e.target.value })}
                options={stockSummary.map((p) => ({ label: `${p.name} (${p.sku})`, value: p.id }))}
                required
              />
            </div>

            <Input
              label="Batch Number *"
              value={batchFormData.batchNumber}
              onChange={(e) => setBatchFormData({ ...batchFormData, batchNumber: e.target.value })}
              placeholder="e.g. BAT-2026-001"
              required
            />

            <Input
              label="Initial Quantity *"
              type="number"
              value={batchFormData.initialQuantity}
              onChange={(e) => setBatchFormData({ ...batchFormData, initialQuantity: Number(e.target.value) })}
              required
            />

            <Input
              label="Manufacturing Date"
              type="date"
              value={batchFormData.mfgDate}
              onChange={(e) => setBatchFormData({ ...batchFormData, mfgDate: e.target.value })}
            />

            <Input
              label="Expiry / Retest Date"
              type="date"
              value={batchFormData.expiryDate}
              onChange={(e) => setBatchFormData({ ...batchFormData, expiryDate: e.target.value })}
            />

            <div className="sm:col-span-2">
              <Input
                label="Storage Warehouse Location"
                value={batchFormData.storageLocation}
                onChange={(e) => setBatchFormData({ ...batchFormData, storageLocation: e.target.value })}
                placeholder="Main Warehouse - Kukatpally, Rack B-04"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={() => setBatchModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={submitting}>
              Register Batch & Stock
            </Button>
          </div>
        </form>
      </Modal>

      {/* Adjust Stock Modal */}
      <Modal
        isOpen={adjustModalOpen}
        onClose={() => setAdjustModalOpen(false)}
        title={`Adjust Stock: ${selectedBatchForAdjust?.product.name || ""}`}
      >
        <form onSubmit={handleAdjustStock} className="space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {selectedBatchForAdjust && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
              <div>
                <p className="font-semibold text-slate-800">
                  Batch: {selectedBatchForAdjust.batchNumber}
                </p>
                <p className="text-[11px] text-slate-500">
                  Location: {selectedBatchForAdjust.storageLocation}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Current Balance</span>
                <p className="font-bold text-slate-900 text-sm">
                  {selectedBatchForAdjust.currentQuantity} {selectedBatchForAdjust.product.unitOfMeasurement || "KG"}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Adjustment Action *"
              value={adjustFormData.type}
              onChange={(e) => setAdjustFormData({ ...adjustFormData, type: e.target.value })}
              options={[
                { label: "Increase Stock (+)", value: "INCREASE" },
                { label: "Decrease Stock (-)", value: "DECREASE" },
                { label: "Physical Count Reconciliation", value: "RECONCILIATION" },
              ]}
              required
            />

            <Input
              label="Quantity *"
              type="number"
              value={adjustFormData.quantityChange}
              onChange={(e) => setAdjustFormData({ ...adjustFormData, quantityChange: Number(e.target.value) })}
              required
            />
          </div>

          <Input
            label="Document Reference"
            value={adjustFormData.documentRef}
            onChange={(e) => setAdjustFormData({ ...adjustFormData, documentRef: e.target.value })}
            placeholder="e.g. Audit Slip #104 / GRN discrepancy"
          />

          <Input
            label="Reason for Adjustment *"
            value={adjustFormData.reason}
            onChange={(e) => setAdjustFormData({ ...adjustFormData, reason: e.target.value })}
            placeholder="e.g. Annual stock physical count reconciliation"
            required
          />

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={() => setAdjustModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={submitting}>
              Apply & Log Adjustment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

type InventoryTab = "stock" | "batches" | "adjustments" | "ledger" | "requirement";
/** Opens a tab from the URL (?tab=ledger), also when the sidebar link is clicked on this page. */
function TabFromUrl({ onTab }: { onTab: (t: InventoryTab) => void }) {
  const tab = useSearchParams().get("tab");
  useEffect(() => {
    if (tab === "ledger" || tab === "requirement" || tab === "batches" || tab === "adjustments" || tab === "stock") onTab(tab);
  }, [tab, onTab]);
  return null;
}
