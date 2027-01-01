"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { FileText, Plus, Search, Copy, Trash2, Download, Edit2 } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { EmptyState, StatusBadge } from "@/components/UiPrimitives";
import { LoadingPill } from "@/components/ui/spinner";
import { getCached, setCached } from "@/lib/client-cache";
import { formatMoney } from "@/lib/finance";
import { toDateKey } from "@/lib/date";

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  clientName: string;
  issueDate: string;
  dueDate: string;
  grandTotal: string;
  balanceDue: string;
  currency: string;
  status: string;
}

function InvoicesListInner({ business }: { business: ActiveBusiness }) {
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const cacheKey = `invoices:${business.id}:${status}:${q}`;
  const [invoices, setInvoices] = useState<InvoiceRow[]>(
    () => getCached<InvoiceRow[]>(`invoices:${business.id}:all:`) ?? []
  );
  const [loading, setLoading] = useState(
    () => getCached<InvoiceRow[]>(`invoices:${business.id}:all:`) === undefined
  );

  const load = async (s = status, query = q) => {
    const key = `invoices:${business.id}:${s}:${query}`;
    try {
      const res = await fetch(
        `/api/invoices?businessId=${business.id}&status=${encodeURIComponent(s)}&q=${encodeURIComponent(query)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const d = await res.json();
        const list = d.invoices || [];
        setInvoices(list);
        setCached(key, list);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const cached = getCached<InvoiceRow[]>(cacheKey);
    if (cached) {
      setInvoices(cached);
      setLoading(false);
    }
    const timer = setTimeout(() => load(status, q), q ? 250 : 0);
    return () => clearTimeout(timer);
  }, [business.id, status, q]);

  const handleDuplicate = async (id: string) => {
    await fetch(`/api/invoices/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ businessId: business.id, action: "duplicate" }),
    });
    load();
  };

  const handleDeleteDraft = async (id: string) => {
    if (!confirm("Delete this draft invoice?")) return;
    await fetch(`/api/invoices/${id}?businessId=${business.id}`, { method: "DELETE" });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6f675f] dark:text-[#b8afa6] absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search invoice # or title..."
              className="pl-9 pr-4 py-2 text-xs rounded-full border border-black/10 dark:border-white/15 bg-white/70 dark:bg-white/5 backdrop-blur-sm focus:outline-none"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3.5 py-2 text-xs rounded-full border border-black/10 dark:border-white/15 bg-white/70 dark:bg-white/5 backdrop-blur-sm focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="sent">Sent</option>
            <option value="viewed">Viewed</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="paid">Paid</option>
            <option value="overdue">Overdue</option>
            <option value="disputed">Disputed</option>
            <option value="void">Void</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        <Link
          href="/app/invoices/new"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold btn-espresso rounded-full"
        >
          <Plus className="w-4 h-4" /> Create Invoice
        </Link>
      </div>

      {loading && invoices.length === 0 ? (
        <LoadingPill label="Loading invoices..." />
      ) : invoices.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-5 h-5" />}
          title="No invoices found"
          description="Create your first invoice or import billable time entries to start billing clients."
          action={
            <Link
              href="/app/invoices/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold btn-espresso rounded-full"
            >
              <Plus className="w-4 h-4" /> New Invoice
            </Link>
          }
        />
      ) : (
        <div className="glass-card rounded-3xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-black/5 dark:border-white/10 bg-white/40 dark:bg-white/5 text-[11px] uppercase tracking-wider text-[#6f675f] dark:text-[#b8afa6]">
                  <th className="py-3 px-5">Invoice #</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Issue Date</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Balance Due</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/10">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-white/40 dark:hover:bg-white/5 transition-colors">
                    <td className="py-3 px-5 font-mono-num font-semibold">
                      <Link
                        href={`/app/invoices/${inv.id}`}
                        className="text-[#8b6b4a] dark:text-[#d6b38a] hover:underline"
                      >
                        {inv.invoiceNumber}
                      </Link>
                    </td>
                    <td className="py-3 px-4">{inv.clientName}</td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">
                      {toDateKey(inv.issueDate)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">
                      {toDateKey(inv.dueDate)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold">
                      {formatMoney(inv.grandTotal, inv.currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num">
                      {formatMoney(inv.balanceDue, inv.currency)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={inv.status} />
                    </td>
                    <td className="py-3 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <a
                          href={`/api/invoices/${inv.id}/pdf?businessId=${business.id}`}
                          target="_blank"
                          rel="noreferrer"
                          title="Download PDF"
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                        >
                          <Download className="w-4 h-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(inv.id)}
                          title="Duplicate"
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        {inv.status === "draft" && (
                          <>
                            <Link
                              href={`/app/invoices/${inv.id}/edit`}
                              title="Edit draft"
                              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                            >
                              <Edit2 className="w-4 h-4" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleDeleteDraft(inv.id)}
                              title="Delete draft"
                              className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default function InvoicesPage() {
  return (
    <AppShell title="Invoices">
      {({ business }) => <InvoicesListInner business={business} />}
    </AppShell>
  );
}
