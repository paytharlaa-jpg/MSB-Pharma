import React from "react";
import { FolderOpen } from "lucide-react";

export interface EmptyStateProps {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  /** An element (<Icon />) or an icon component (Icon); both are supported. */
  icon?: React.ReactNode | React.ElementType;
  /** Shorthand for a single action button. */
  actionLabel?: string;
  onAction?: () => void;
}

function renderIcon(icon: EmptyStateProps["icon"]) {
  if (!icon) return <FolderOpen className="w-6 h-6" />;
  if (React.isValidElement(icon) || typeof icon === "string" || typeof icon === "number") return icon;
  const Icon = icon as React.ElementType;
  return <Icon className="w-6 h-6" />;
}

export function EmptyState({
  title = "No records found",
  description = "No items match your active search or date filters.",
  action,
  icon,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
      <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
        {renderIcon(icon)}
      </div>
      <h4 className="text-sm font-semibold text-slate-800">{title}</h4>
      <p className="text-xs text-slate-500 mt-1 max-w-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
      {!action && actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#1b4db3] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#163f94]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
