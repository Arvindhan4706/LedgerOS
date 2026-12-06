"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

const STATUS_STYLES: Record<string, string> = {
  paid: "bg-emerald-500/15 text-emerald-800 border-emerald-500/30 dark:text-emerald-300",
  accepted: "bg-emerald-500/15 text-emerald-800 border-emerald-500/30 dark:text-emerald-300",
  approved: "bg-emerald-500/15 text-emerald-800 border-emerald-500/30 dark:text-emerald-300",
  completed: "bg-emerald-500/15 text-emerald-800 border-emerald-500/30 dark:text-emerald-300",
  active: "bg-[#24211e]/10 text-[#24211e] border-[#24211e]/20 dark:bg-white/15 dark:text-white dark:border-white/25",
  converted: "bg-[#8b6b4a]/15 text-[#6b4f33] border-[#8b6b4a]/30 dark:text-[#d8b48e]",
  sent: "bg-[#8b6b4a]/15 text-[#6b4f33] border-[#8b6b4a]/30 dark:text-[#d8b48e]",
  in_review: "bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300",
  awaiting_approval: "bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300",
  viewed: "bg-sky-500/15 text-sky-800 border-sky-500/30 dark:text-sky-300",
  partially_paid: "bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300",
  pending: "bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300",
  paused: "bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300",
  overdue: "bg-rose-500/15 text-rose-800 border-rose-500/30 dark:text-rose-300",
  changes_requested: "bg-rose-500/15 text-rose-800 border-rose-500/30 dark:text-rose-300",
  failed: "bg-rose-500/15 text-rose-800 border-rose-500/30 dark:text-rose-300",
  rejected: "bg-rose-500/15 text-rose-800 border-rose-500/30 dark:text-rose-300",
  draft: "bg-black/5 text-[#5c554e] border-black/10 dark:bg-white/10 dark:text-[#b7afa6] dark:border-white/15",
  todo: "bg-black/5 text-[#5c554e] border-black/10 dark:bg-white/10 dark:text-[#b7afa6] dark:border-white/15",
  in_progress: "bg-sky-500/15 text-sky-800 border-sky-500/30 dark:text-sky-300",
  review: "bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300",
  done: "bg-emerald-500/15 text-emerald-800 border-emerald-500/30 dark:text-emerald-300",
  void: "bg-black/5 text-[#5c554e] border-black/10 dark:bg-white/10 dark:text-[#b7afa6]",
  cancelled: "bg-black/5 text-[#5c554e] border-black/10 dark:bg-white/10 dark:text-[#b7afa6]",
  archived: "bg-black/5 text-[#5c554e] border-black/10 dark:bg-white/10 dark:text-[#b7afa6]",
};

export function StatusBadge({ status }: { status: string }) {
  const key = status.toLowerCase();
  const cls = STATUS_STYLES[key] || STATUS_STYLES.draft;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border backdrop-blur-xs capitalize ${cls}`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

export function KpiCard({
  label,
  value,
  subtext,
  icon,
}: {
  label: string;
  value: string;
  subtext?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="glass-card rounded-3xl p-5 transition-transform duration-150 hover:-translate-y-0.5">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-[#5c554e] dark:text-[#b7afa6]">{label}</span>
        {icon && (
          <span className="w-8 h-8 rounded-full bg-[#24211e]/8 dark:bg-white/10 text-[#24211e] dark:text-white flex items-center justify-center">
            {icon}
          </span>
        )}
      </div>
      <div className="text-2xl font-bold text-[#1f1c19] dark:text-white tabular-nums tracking-tight">
        {value}
      </div>
      {subtext && (
        <div className="mt-1.5 text-xs text-[#5c554e] dark:text-[#b7afa6] tabular-nums">
          {subtext}
        </div>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="glass-card rounded-3xl p-10 text-center">
      <div className="mx-auto w-12 h-12 rounded-2xl bg-[#24211e] text-white dark:bg-white dark:text-[#1f1c19] flex items-center justify-center mb-3 shadow-sm">
        {icon}
      </div>
      <h3 className="text-sm font-bold text-[#1f1c19] dark:text-white">{title}</h3>
      <p className="text-xs text-[#5c554e] dark:text-[#b7afa6] mt-1 max-w-md mx-auto">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1a1714]/40 backdrop-blur-md p-4">
      <div
        className={`w-full ${maxWidth} glass-card rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col`}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/8 dark:border-white/10">
          <h3 className="text-sm font-bold text-[#1f1c19] dark:text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#5c554e] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function AlertBanner({
  variant = "info",
  message,
}: {
  variant?: "info" | "success" | "warning" | "error";
  message: string;
}) {
  const styles = {
    info: "bg-white/65 text-[#24211e] border-white/70 dark:bg-white/10 dark:text-white dark:border-white/15",
    success:
      "bg-emerald-500/15 text-emerald-900 border-emerald-500/30 dark:text-emerald-200 dark:border-emerald-500/30",
    warning:
      "bg-amber-500/15 text-amber-900 border-amber-500/30 dark:text-amber-200 dark:border-amber-500/30",
    error:
      "bg-rose-500/15 text-rose-900 border-rose-500/30 dark:text-rose-200 dark:border-rose-500/30",
  }[variant];
  const Icon =
    variant === "success" ? CheckCircle2 : variant === "warning" || variant === "error" ? AlertTriangle : Info;
  return (
    <div className={`flex items-start gap-2.5 p-3.5 rounded-2xl border backdrop-blur-md text-xs ${styles}`}>
      <Icon className="w-4 h-4 shrink-0 mt-0.5" />
      <span>{message}</span>
    </div>
  );
}
