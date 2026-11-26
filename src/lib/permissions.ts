export type UserRole = "SUPER_ADMIN" | "SALES" | "ACCOUNTS" | "INVENTORY" | string;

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
  { key: "reports", label: "Reports & Exports", description: "Sales registers & analytics", href: "/dashboard/reports" },
  { key: "settings", label: "Employee & System Settings", description: "User accounts, roles & configurations", href: "/dashboard/settings", adminOnly: true },
  { key: "audit-logs", label: "Audit Logs", description: "Traceable activity trail for 21 CFR", href: "/dashboard/audit-logs", adminOnly: true },
];

export const DEFAULT_ROLE_MODULES: Record<string, string[]> = {
  SUPER_ADMIN: ALL_MODULES.map((m) => m.key),
  SALES: ["dashboard", "enquiries", "products", "inventory", "customers", "quotations", "reports"],
  ACCOUNTS: ["dashboard", "products", "customers", "suppliers", "purchasing", "quotations", "invoices", "delivery-challans", "reports"],
  INVENTORY: ["dashboard", "products", "inventory", "suppliers", "purchasing", "grn", "delivery-challans", "reports"],
};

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
