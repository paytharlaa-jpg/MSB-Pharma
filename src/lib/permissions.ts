export type UserRole = "SUPER_ADMIN" | "SALES" | "ACCOUNTS" | "INVENTORY" | "PURCHASE" | "OTHER" | string;

export interface ModuleDefinition {
  key: string;
  label: string;
  description: string;
  href: string;
  adminOnly?: boolean;
}

export const ALL_MODULES: ModuleDefinition[] = [
  { key: "dashboard", label: "Dashboard", description: "Business overview & metrics", href: "/dashboard" },
  { key: "enquiries", label: "Enquiries & Leads", description: "Customer inquiries & RFQs", href: "/dashboard/enquiries" },
  { key: "products", label: "Product Master", description: "Pharma catalog & chemical specs", href: "/dashboard/products" },
  { key: "inventory", label: "Inventory & Batches", description: "Stock levels, batches & allocations", href: "/dashboard/inventory" },
  { key: "customers", label: "Customers Management", description: "Buyer directory, GSTIN & status", href: "/dashboard/customers" },
  { key: "suppliers", label: "Suppliers Management", description: "Vendor records & certifications", href: "/dashboard/suppliers" },
  { key: "purchasing", label: "Purchase Orders", description: "Procurement orders & PO slips", href: "/dashboard/purchasing" },
  { key: "grn", label: "Goods Receipt (GRN)", description: "Inward inspection & QA releases", href: "/dashboard/grn" },
  { key: "quotations", label: "Quotations", description: "Commercial sales quotes & PDFs", href: "/dashboard/quotations" },
  { key: "invoices", label: "Invoices & Payments", description: "Tax invoices & payment tracking", href: "/dashboard/invoices" },
  { key: "delivery-challans", label: "Delivery Challans", description: "Dispatch slips & driver transport", href: "/dashboard/delivery-challans" },
  { key: "proformas", label: "Proforma Invoices", description: "Advance payment / order confirmation", href: "/dashboard/proformas" },
  { key: "export-invoices", label: "Export Invoices & Packing", description: "Commercial invoices under LUT + packing lists", href: "/dashboard/export-invoices" },
  { key: "sales-returns", label: "Sales Returns", description: "Domestic sales returns & credit notes", href: "/dashboard/sales-returns" },
  { key: "reports", label: "Reports & Exports", description: "Sales registers & analytics", href: "/dashboard/reports" },
  { key: "settings", label: "Employee & System Settings", description: "User accounts, roles & configurations", href: "/dashboard/settings", adminOnly: true },
  { key: "audit-logs", label: "Audit Logs", description: "Traceable activity trail for 21 CFR", href: "/dashboard/audit-logs", adminOnly: true },
];

export const DEFAULT_ROLE_MODULES: Record<string, string[]> = {
  SUPER_ADMIN: ALL_MODULES.map((m) => m.key),
  SALES: ["dashboard", "enquiries", "products", "inventory", "customers", "quotations", "proformas", "reports"],
  ACCOUNTS: ["dashboard", "products", "customers", "suppliers", "purchasing", "quotations", "proformas", "invoices", "export-invoices", "sales-returns", "delivery-challans", "reports"],
  INVENTORY: ["dashboard", "products", "inventory", "suppliers", "purchasing", "grn", "delivery-challans", "reports"],
  PURCHASE: ["dashboard", "products", "inventory", "suppliers", "purchasing", "grn", "reports"],
  // "Other" sees only the screens the admin ticks for that person, and can never edit
  OTHER: ["dashboard"],
};

/** Staff role groups shown when adding / editing an employee. */
export const ROLE_OPTIONS = [
  { value: "SUPER_ADMIN", label: "Super Admin (full access)" },
  { value: "SALES", label: "Sales" },
  { value: "ACCOUNTS", label: "Accounts" },
  { value: "INVENTORY", label: "Inventory / Warehouse" },
  { value: "PURCHASE", label: "Purchases / Procurement" },
  { value: "OTHER", label: "Other (view-only, chosen screens)" },
];

/** View-only roles can open their screens but cannot create, edit or delete anything. */
export function canUserWrite(user: { role?: string } | null | undefined): boolean {
  return !!user && user.role !== "OTHER";
}

export function parseAllowedModules(allowedModulesStr?: string | null): string[] | null {
  if (!allowedModulesStr) return null;
  try {
    const parsed = JSON.parse(allowedModulesStr);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // fallback if comma separated
    return allowedModulesStr.split(",").map((s) => s.trim()).filter(Boolean);
  }
  return null;
}

export function canUserAccessModule(
  user: { role?: string; allowedModules?: string | string[] | null },
  moduleKey: string
): boolean {
  if (!user) return false;
  const role = user.role || "SALES";
  if (role === "SUPER_ADMIN") return true;

  // Admin-only modules
  const targetModule = ALL_MODULES.find((m) => m.key === moduleKey);
  if (targetModule?.adminOnly) return false;

  // Custom allowed modules override
  if (user.allowedModules) {
    const modules = Array.isArray(user.allowedModules)
      ? user.allowedModules
      : parseAllowedModules(user.allowedModules);
    if (modules && modules.length > 0) {
      return modules.includes(moduleKey);
    }
  }

  // Fallback to role-based default
  const defaultList = DEFAULT_ROLE_MODULES[role] || DEFAULT_ROLE_MODULES.SALES;
  return defaultList.includes(moduleKey);
}
