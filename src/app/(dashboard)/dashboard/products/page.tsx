"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  Package,
  Plus,
  Pencil,
  Trash2,
  Search,
  Filter,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
  Layers,
  Eye,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { ProductMasterTools } from "@/components/dashboard/ProductMasterTools";
import { ProductStockPanel } from "@/components/dashboard/ProductStockPanel";
import { GradePicker } from "@/components/dashboard/GradePicker";
import { useCurrentUser } from "@/components/dashboard/useCurrentUser";
import { EmptyState } from "@/components/ui/EmptyState";

interface Product {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  category: { id: string; name: string; slug: string };
  grade: string | null;
  therapeuticCategory: string | null;
  subCategory: string | null;
  strength: string | null;
  casNumber: string | null;
  ihDmf: string | null;
  description: string | null;
  unitOfMeasurement: string;
  minimumStock: number;
  isApprovedForPublic: boolean;
  isActive: boolean;
  batches: Array<{
    id: string;
    batchNumber: string;
    currentQuantity: number;
    expiryDate: string | null;
    storageLocation: string;
  }>;
  _count: {
    batches: number;
    poItems: number;
    grnItems: number;
    quotationItems: number;
    invoiceItems: number;
    challanItems: number;
  };
}

interface Category {
  id: string;
  name: string;
  slug: string;
  _count?: { products: number };
}

export default function ProductsPage() {
  const { isSuperAdmin, canEdit } = useCurrentUser();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [viewProduct, setViewProduct] = useState<Product | null>(null);

  // Form states
  const [formData, setFormData] = useState({
    sku: "",
    name: "",
    categoryId: "",
    grade: "",
    therapeuticCategory: "",
    subCategory: "",
    strength: "",
    casNumber: "",
    ihDmf: "",
    description: "",
    unitOfMeasurement: "KG",
    minimumStock: 25,
    isApprovedForPublic: true,
    isActive: true,
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/products");
      const json = await res.json();
      if (json.success) {
        setProducts(json.products);
        setCategories(json.categories);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const openCreateModal = () => {
    setEditProduct(null);
    setFormData({
      sku: "",
      name: "",
      categoryId: categories[0]?.id || "",
      grade: "",
      therapeuticCategory: "",
      subCategory: "",
      strength: "",
      casNumber: "",
      ihDmf: "",
      description: "",
      unitOfMeasurement: "KG",
      minimumStock: 25,
      isApprovedForPublic: true,
      isActive: true,
    });
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    setEditProduct(p);
    setFormData({
      sku: p.sku,
      name: p.name,
      categoryId: p.categoryId,
      grade: p.grade || "",
      therapeuticCategory: p.therapeuticCategory || "",
      subCategory: p.subCategory || "",
      strength: p.strength || "",
      casNumber: p.casNumber || "",
      ihDmf: p.ihDmf || "",
      description: p.description || "",
      unitOfMeasurement: p.unitOfMeasurement || "KG",
      minimumStock: p.minimumStock || 0,
      isApprovedForPublic: p.isApprovedForPublic,
      isActive: p.isActive,
    });
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setErrorMsg("Product name is required");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const url = editProduct ? `/api/products/${editProduct.id}` : "/api/products";
      const method = editProduct ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save product");

      setSuccessMsg(editProduct ? "Product updated successfully" : "Product created successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
      setModalOpen(false);
      fetchProducts();
    } catch (err: any) {
      setErrorMsg(err.message || "An error occurred");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!productToDelete) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/products/${productToDelete.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete product");

      setSuccessMsg(json.message || "Product processed successfully");
      setTimeout(() => setSuccessMsg(null), 3000);
      setDeleteModalOpen(false);
      setProductToDelete(null);
      fetchProducts();
    } catch (err: any) {
      alert(err.message || "Failed to delete product");
    } finally {
      setSubmitting(false);
    }
  };

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.sku.toLowerCase().includes(search.toLowerCase()) ||
        (p.casNumber && p.casNumber.toLowerCase().includes(search.toLowerCase())) ||
        (p.therapeuticCategory && p.therapeuticCategory.toLowerCase().includes(search.toLowerCase()));

      const matchesCat = selectedCategory === "ALL" || p.category.slug === selectedCategory;

      return matchesSearch && matchesCat;
    });
  }, [products, search, selectedCategory]);

  const stats = useMemo(() => {
    const total = products.length;
    const active = products.filter((p) => p.isActive).length;
    const lowStock = products.filter((p) => {
      const totalStock = p.batches.reduce((s, b) => s + (b.currentQuantity || 0), 0);
      return totalStock <= p.minimumStock;
    }).length;
    const totalBatches = products.reduce((s, p) => s + (p._count?.batches || 0), 0);

    return { total, active, lowStock, totalBatches };
  }, [products]);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Product Master Catalog</h1>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-[#00488F]">
              {products.length} Products
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage pharmaceutical ingredients, specifications, grades, CAS numbers, and public catalog visibility.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchProducts} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
          <ProductMasterTools onChanged={fetchProducts} isSuperAdmin={isSuperAdmin} canEdit={canEdit} />
          {canEdit && (
            <Button variant="primary" size="sm" onClick={openCreateModal}>
              <Plus className="w-3.5 h-3.5" />
              <span>Add New Product</span>
            </Button>
          )}
        </div>
      </div>

      {/* Alert Banners */}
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

      {/* Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total Products</p>
          <p className="text-xl font-bold text-slate-900 mt-1">{stats.total}</p>
        </div>
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-xs">
          <p className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">Active Catalog</p>
          <p className="text-xl font-bold text-emerald-700 mt-1">{stats.active}</p>
        </div>
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-xs">
          <p className="text-[11px] font-semibold text-amber-600 uppercase tracking-wider">Under Min Stock</p>
          <p className="text-xl font-bold text-amber-700 mt-1">{stats.lowStock}</p>
        </div>
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-xs">
          <p className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider">Tracked Batches</p>
          <p className="text-xl font-bold text-blue-700 mt-1">{stats.totalBatches}</p>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by Product Name, SKU, CAS No..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#00488F]/20 focus:border-[#00488F]"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-hidden focus:border-[#00488F]"
          >
            <option value="ALL">All Categories ({products.length})</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name} ({c._count?.products ?? products.filter((p) => p.categoryId === c.id).length})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Products Table Card */}
      <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400">Loading product master records...</div>
        ) : filteredProducts.length === 0 ? (
          <div className="p-12">
            <EmptyState
              icon={Package}
              title="No products match your search"
              description="Adjust your search criteria or click 'Add New Product' to register a new chemical compound."
              actionLabel="Add Product"
              onAction={openCreateModal}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">Product Name & Grade</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">SKU / CAS No</th>
                  <th className="py-3 px-4 text-right">Available Stock</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredProducts.map((p) => {
                  const totalStock = p.batches.reduce((sum, b) => sum + (b.currentQuantity || 0), 0);
                  const isLow = totalStock <= p.minimumStock;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500">
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-medium">
                            {p.grade || "IP/BP/USP"}
                          </span>
                          {p.therapeuticCategory && (
                            <span className="text-slate-400">• {p.therapeuticCategory}</span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="text-slate-600 font-medium">{p.category?.name}</span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-mono text-[11px] text-[#00488F] font-semibold">{p.sku}</div>
                        <div className="text-[10px] text-slate-400">CAS: {p.casNumber || "N/A"}</div>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className={`font-semibold ${isLow ? "text-amber-700" : "text-slate-900"}`}>
                          {totalStock.toLocaleString("en-IN")} {p.unitOfMeasurement}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {p.batches.length} batch(es) • Min: {p.minimumStock}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-center">
                        <StatusBadge status={p.isActive ? "ACTIVE" : "INACTIVE"} />
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setViewProduct(p)}
                            title="View Details"
                            className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => openEditModal(p)}
                            title="Edit Product"
                            className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setProductToDelete(p);
                              setDeleteModalOpen(true);
                            }}
                            title="Delete / Archive Product"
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

      {/* Add / Edit Product Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editProduct ? `Edit Product: ${editProduct.name}` : "Add New Pharmaceutical Product"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <Input
                label="Product / Chemical Name *"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Paracetamol / Acetaminophen"
                required
              />
            </div>

            <Input
              label="SKU Code"
              value={formData.sku}
              onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
              placeholder="Leave blank for auto MSB-XXXX"
            />

            <Select
              label="Category *"
              value={formData.categoryId}
              onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
              options={categories.map((c) => ({ label: c.name, value: c.id }))}
              required
            />

            <div className="space-y-2">
              <Input
                label="Grade / Pharmacopoeia (select one or more)"
                value={formData.grade}
                onChange={(e) => setFormData({ ...formData, grade: e.target.value })}
                placeholder="Select below, or type another grade"
              />
              <GradePicker value={formData.grade} onChange={(grade) => setFormData({ ...formData, grade })} />
            </div>

            <Input
              label="Therapeutic Category / API End Use"
              value={formData.therapeuticCategory}
              onChange={(e) => setFormData({ ...formData, therapeuticCategory: e.target.value })}
              placeholder="e.g. Cardiovascular / Olmesartan"
            />

            <Input
              label="Sub-Category / Group"
              value={formData.subCategory}
              onChange={(e) => setFormData({ ...formData, subCategory: e.target.value })}
              placeholder="e.g. Antioxidants / Vitamin D3 Impurities"
            />

            <Input
              label="Strength (Pellets)"
              value={formData.strength}
              onChange={(e) => setFormData({ ...formData, strength: e.target.value })}
              placeholder="e.g. 7.5%, 8.5%"
            />

            <Input
              label="CAS Number"
              value={formData.casNumber}
              onChange={(e) => setFormData({ ...formData, casNumber: e.target.value })}
              placeholder="e.g. 103-90-2"
            />

            <Input
              label="IH / DMF Status"
              value={formData.ihDmf}
              onChange={(e) => setFormData({ ...formData, ihDmf: e.target.value })}
              placeholder="e.g. USDMF / EDQM Available"
            />

            <div className="grid grid-cols-2 gap-2">
              <Input
                label="Unit (UOM)"
                value={formData.unitOfMeasurement}
                onChange={(e) => setFormData({ ...formData, unitOfMeasurement: e.target.value })}
                placeholder="KG"
              />
              <Input
                label="Min Stock Alert"
                type="number"
                value={formData.minimumStock}
                onChange={(e) => setFormData({ ...formData, minimumStock: Number(e.target.value) })}
              />
            </div>

            <div className="flex items-center gap-4 pt-4 sm:col-span-2 border-t border-slate-100">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.isApprovedForPublic}
                  onChange={(e) => setFormData({ ...formData, isApprovedForPublic: e.target.checked })}
                  className="rounded text-[#00488F] focus:ring-[#00488F]"
                />
                <span>Show on Public Website</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.isActive}
                  onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                  className="rounded text-[#00488F] focus:ring-[#00488F]"
                />
                <span>Active Status</span>
              </label>
            </div>

            <div className="sm:col-span-2">
              <Textarea
                label="Product Description / Specifications"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                rows={2}
                placeholder="Physical appearance, solubility, storage conditions..."
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={submitting}>
              {editProduct ? "Update Product Details" : "Create Product"}
            </Button>
          </div>
        </form>
        {editProduct && canEdit && (
          <ProductStockPanel
            key={editProduct.id}
            productId={editProduct.id}
            unit={editProduct.unitOfMeasurement || "KG"}
            initialBatches={editProduct.batches}
            onChanged={fetchProducts}
          />
        )}
      </Modal>

      {/* View Product Details Modal */}
      {viewProduct && (
        <Modal
          isOpen={Boolean(viewProduct)}
          onClose={() => setViewProduct(null)}
          title={`Product: ${viewProduct.name}`}
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-2 gap-3">
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold">SKU</span>
                <p className="font-mono font-bold text-slate-900">{viewProduct.sku}</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Category</span>
                <p className="font-semibold text-slate-900">{viewProduct.category.name}</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold">CAS Number</span>
                <p className="text-slate-900">{viewProduct.casNumber || "N/A"}</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Grade</span>
                <p className="text-slate-900">{viewProduct.grade || "IP/BP/USP"}</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Therapeutic Category</span>
                <p className="text-slate-900">{viewProduct.therapeuticCategory || "N/A"}</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Regulatory / DMF</span>
                <p className="text-slate-900">{viewProduct.ihDmf || "N/A"}</p>
              </div>
            </div>

            {viewProduct.description && (
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Description</span>
                <p className="text-slate-700 mt-1 leading-relaxed">{viewProduct.description}</p>
              </div>
            )}

            <div>
              <span className="text-[10px] text-slate-400 uppercase font-semibold">Associated Batches ({viewProduct.batches.length})</span>
              {viewProduct.batches.length === 0 ? (
                <p className="text-slate-400 italic py-2">No batches recorded for this product yet.</p>
              ) : (
                <div className="space-y-1.5 mt-1.5 max-h-40 overflow-y-auto">
                  {viewProduct.batches.map((b) => (
                    <div key={b.id} className="p-2 rounded bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <div>
                        <span className="font-mono font-semibold text-slate-800">{b.batchNumber}</span>
                        <span className="text-slate-400 text-[10px] ml-2">Loc: {b.storageLocation}</span>
                      </div>
                      <div className="font-bold text-slate-900">
                        {b.currentQuantity} {viewProduct.unitOfMeasurement}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <Button size="sm" variant="outline" onClick={() => setViewProduct(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete / Archive Confirmation Modal */}
      {deleteModalOpen && productToDelete && (
        <Modal
          isOpen={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          title="Confirm Product Deletion / Archival"
        >
          <div className="space-y-3 text-xs">
            <p className="text-slate-700">
              Are you sure you want to remove <strong className="text-slate-900">{productToDelete.name}</strong> ({productToDelete.sku})?
            </p>
            <p className="text-slate-500 text-[11px]">
              If this product has associated batches, purchase orders, or invoices, it will be safely archived (deactivated) to preserve historical audit integrity.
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
