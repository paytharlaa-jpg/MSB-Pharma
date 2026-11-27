"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import {
  LayoutDashboard,
  MessageSquare,
  Package,
  Boxes,
  Users,
  Truck,
  ShoppingCart,
  FileCheck2,
  FileText,
  BookOpen,
  FileSignature,
  Ship,
  Undo2,
  Receipt,
  Send,
  BarChart3,
  Settings,
  ShieldCheck,
  LogOut,
  ChevronRight,
  Menu,
  X,
} from "lucide-react";
import { canUserAccessModule } from "@/lib/permissions";

interface UserInfo {
  id: string;
  name: string;
  email: string;
  role: string;
  designation?: string | null;
  allowedModules?: string | null;
}

export function Sidebar({ user }: { user: UserInfo | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch (e) {
      console.error(e);
    }
  };

  const allNavItems = [
    { key: "dashboard", label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { key: "enquiries", label: "Enquiries & Leads", href: "/dashboard/enquiries", icon: MessageSquare },
    { key: "products", label: "Product Master", href: "/dashboard/products", icon: Package },
    { key: "inventory", label: "Inventory & Batches", href: "/dashboard/inventory", icon: Boxes },
    { key: "inventory", label: "Stock Ledger", href: "/dashboard/inventory?tab=ledger", icon: BookOpen },
    { key: "customers", label: "Customers", href: "/dashboard/customers", icon: Users },
    { key: "suppliers", label: "Suppliers", href: "/dashboard/suppliers", icon: Truck },
    { key: "purchasing", label: "Purchase Orders", href: "/dashboard/purchasing", icon: ShoppingCart },
    { key: "grn", label: "Goods Receipt (GRN)", href: "/dashboard/grn", icon: FileCheck2 },
    { key: "quotations", label: "Quotations", href: "/dashboard/quotations", icon: FileText },
    { key: "proformas", label: "Proforma Invoices", href: "/dashboard/proformas", icon: FileSignature },
    { key: "invoices", label: "Invoices & Payments", href: "/dashboard/invoices", icon: Receipt },
    { key: "export-invoices", label: "Export Invoice & Packing", href: "/dashboard/export-invoices", icon: Ship },
    { key: "sales-returns", label: "Sales Returns", href: "/dashboard/sales-returns", icon: Undo2 },
    { key: "delivery-challans", label: "Delivery Challans", href: "/dashboard/delivery-challans", icon: Send },
    { key: "reports", label: "Reports & Exports", href: "/dashboard/reports", icon: BarChart3 },
    { key: "settings", label: "Employee & Settings", href: "/dashboard/settings", icon: Settings },
    { key: "audit-logs", label: "Audit Logs", href: "/dashboard/audit-logs", icon: ShieldCheck },
  ];

  const authorizedNavItems = allNavItems.filter((item) =>
    user ? canUserAccessModule(user, item.key) : true
  );

  return (
    <>
      {/* Mobile Hamburger Toggle */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-[#0B1F33] text-white px-4 py-3 flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <Image
            src="/images/logo-msb-pharmachem.png"
            alt="MSB Logo"
            width={32}
            height={32}
            className="rounded-full bg-white p-0.5"
          />
          <span className="font-bold text-sm tracking-wide">MSB PHARMACHEM</span>
        </div>
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
          aria-label="Toggle Navigation"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-40 w-64 bg-[#0B1F33] text-slate-200 flex flex-col border-r border-slate-800 transition-transform duration-200 ease-in-out lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="p-4 border-b border-slate-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center p-0.5 shrink-0 shadow-md">
            <Image
              src="/images/logo-msb-pharmachem.png"
              alt="MSB PHARMACHEM"
              width={38}
              height={38}
              className="rounded-full"
            />
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-sm text-white tracking-wide truncate">MSB PHARMACHEM</h1>
            <p className="text-[10px] text-emerald-400 font-medium tracking-wider uppercase">
              {user?.role === "SUPER_ADMIN" ? "Admin Enterprise Portal" : "Employee Portal"}
            </p>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {authorizedNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  isActive
                    ? "bg-[#00488F] text-white shadow-xs"
                    : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-emerald-400" : "text-slate-400"}`} />
                  <span className="truncate">{item.label}</span>
                </div>
                {isActive && <ChevronRight className="w-3.5 h-3.5 text-white shrink-0" />}
              </Link>
            );
          })}
        </nav>

        {/* User Profile & Logout */}
        <div className="p-3 border-t border-slate-800 bg-[#071827]/60">
          <div className="flex items-center justify-between px-2 py-1 mb-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{user?.name || "Staff Member"}</p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-emerald-400 font-semibold border border-slate-700 uppercase truncate max-w-[170px]">
                  {user?.designation || (user?.role === "SUPER_ADMIN" ? "Admin" : user?.role || "Staff")}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
            <Link
              href="/"
              target="_blank"
              className="text-[11px] text-slate-400 hover:text-emerald-400 transition-colors"
            >
              ↗ Public Website
            </Link>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 text-[11px] text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 px-2 py-1 rounded transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs lg:hidden"
        />
      )}
    </>
  );
}
