"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  ShieldCheck,
  Search,
  Filter,
  RefreshCw,
  Clock,
  User,
  Activity,
  Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

interface AuditLog {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  performedByUserId: string | null;
  userEmail: string | null;
  details: string;
  ipAddress: string | null;
  createdAt: string;
  performedBy?: { name: string; email: string; role: string; designation: string | null } | null;
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("ALL");
  const [actionFilter, setActionFilter] = useState("ALL");

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (entityFilter !== "ALL") params.set("entityType", entityFilter);
      if (actionFilter !== "ALL") params.set("action", actionFilter);

      const res = await fetch(`/api/audit-logs?${params.toString()}`);
      const json = await res.json();
      if (json.success) setLogs(json.auditLogs);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [entityFilter, actionFilter]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const matchSearch =
        (log.userEmail && log.userEmail.toLowerCase().includes(search.toLowerCase())) ||
        (log.performedBy?.name && log.performedBy.name.toLowerCase().includes(search.toLowerCase())) ||
        log.details.toLowerCase().includes(search.toLowerCase()) ||
        log.entityId.toLowerCase().includes(search.toLowerCase());
      return matchSearch;
    });
  }, [logs, search]);

  const parseDetails = (detailsStr: string) => {
    try {
      const parsed = JSON.parse(detailsStr);
      return Object.entries(parsed)
        .map(([k, v]) => `${k}: ${v}`)
        .join(" | ");
    } catch {
      return detailsStr;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Audit Logs & Security Trail</h1>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
              21 CFR Part 11 Compliant
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Immutable chronological record of user authentication, catalog changes, transactions, and security actions.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={fetchLogs} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh Audit Trail</span>
        </Button>
      </div>

      {/* Filters Bar */}
      <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by User, Email, Entity ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#00488F]/20 focus:border-[#00488F]"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-hidden focus:border-[#00488F]"
          >
            <option value="ALL">All Entity Types</option>
            <option value="USER">User Authentication</option>
            <option value="PRODUCT">Product Master</option>
            <option value="BATCH">Batch Records</option>
            <option value="STOCK">Stock Adjustments</option>
            <option value="CUSTOMER">Customers</option>
            <option value="SUPPLIER">Suppliers</option>
            <option value="PO">Purchase Orders</option>
            <option value="GRN">Goods Receipt (GRN)</option>
            <option value="QUOTATION">Quotations</option>
            <option value="INVOICE">Tax Invoices</option>
            <option value="CHALLAN">Delivery Challans</option>
            <option value="SETTINGS">System Settings</option>
          </select>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-hidden focus:border-[#00488F]"
          >
            <option value="ALL">All Actions</option>
            <option value="LOGIN">Login</option>
            <option value="CREATE">Create</option>
            <option value="UPDATE">Update</option>
            <option value="STATUS_CHANGE">Status Change</option>
            <option value="STOCK_ADJUST">Stock Adjustment</option>
            <option value="BLOCK_CUSTOMER">Block Customer</option>
            <option value="BLOCK_SUPPLIER">Block Supplier</option>
            <option value="PASSWORD_RESET">Password Reset</option>
            <option value="DELETE">Delete</option>
          </select>
        </div>
      </div>

      {/* Table Card */}
      <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400">Loading audit log entries...</div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-12">
            <EmptyState
              icon={ShieldCheck}
              title="No audit log events found"
              description="Actions performed across the platform will be automatically recorded in this tamper-evident trail."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">User / Operator</th>
                  <th className="py-3 px-4">Entity Type</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Event Details & Changes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                      <div className="font-mono text-[11px]">
                        {new Date(log.createdAt).toLocaleDateString("en-IN")}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {new Date(log.createdAt).toLocaleTimeString("en-IN")}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">
                        {log.performedBy?.name || log.userEmail || "System Automation"}
                      </div>
                      {log.performedBy?.designation && (
                        <div className="text-[10px] text-slate-400">
                          {log.performedBy.designation}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 uppercase">
                        {log.entityType}
                      </span>
                    </td>

                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          log.action === "CREATE"
                            ? "bg-emerald-50 text-emerald-700"
                            : log.action === "UPDATE" || log.action === "STATUS_CHANGE"
                            ? "bg-blue-50 text-blue-700"
                            : log.action.includes("BLOCK") || log.action === "DELETE"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {log.action.replace("_", " ")}
                      </span>
                    </td>

                    <td className="py-3 px-4">
                      <div className="text-slate-800 font-mono text-[11px] max-w-md truncate">
                        {parseDetails(log.details)}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">ID: {log.entityId}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
