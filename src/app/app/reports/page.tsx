"use client";

import React, { useEffect, useState } from "react";
import { Download, DatabaseBackup } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { KpiCard } from "@/components/UiPrimitives";
import { formatMoney } from "@/lib/finance";
import { toDateKey } from "@/lib/date";

function ReportsInner({ business }: { business: ActiveBusiness }) {
  const [report, setReport] = useState<{
    currency: string;
    kpis: Record<string, string | number>;
    expenseCategories: Array<{ category: string; amount: string }>;
    recentPayments: Array<{
      id: string;
      amount: string;
      currency: string;
      paymentMethod: string;
      paidAt: string;
    }>;
  } | null>(null);

  useEffect(() => {
    fetch(`/api/reports?businessId=${business.id}`)
      .then((r) => r.json())
      .then((d) => setReport(d));
  }, [business.id]);

  if (!report) return <div className="p-8 text-xs text-slate-400">Loading reports...</div>;

  const cur = report.currency || business.defaultCurrency || "";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          Income, expenses, profit, and payment summaries from live records.
        </p>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/reports/export?businessId=${business.id}&dataset=invoices&format=csv`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-black/10 dark:border-white/15 glass-card rounded-lg"
          >
            <Download className="w-3.5 h-3.5" /> Invoices CSV
          </a>
          <a
            href={`/api/reports/export?businessId=${business.id}&dataset=expenses&format=xlsx`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-black/10 dark:border-white/15 glass-card rounded-lg"
          >
            <Download className="w-3.5 h-3.5" /> Expenses XLSX
          </a>
          <a
            href="/api/auth/account"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold btn-espresso rounded-full"
          >
            <DatabaseBackup className="w-3.5 h-3.5" /> Complete Data Backup (JSON)
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          label="Total Income"
          value={formatMoney(report.kpis.totalIncome || 0, cur)}
          subtext={`Invoiced: ${formatMoney(report.kpis.totalInvoiced || 0, cur)}`}
        />
        <KpiCard
          label="Total Expenses"
          value={formatMoney(report.kpis.totalExpenses || 0, cur)}
        />
        <KpiCard
          label="Net Profit"
          value={formatMoney(report.kpis.netProfit || 0, cur)}
          subtext={`Outstanding: ${formatMoney(report.kpis.outstandingPayments || 0, cur)}`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-3xl p-5">
          <h2 className="text-sm font-bold mb-3">Expenses by Category</h2>
          {report.expenseCategories.length === 0 ? (
            <p className="text-xs text-slate-400">No expenses recorded yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {report.expenseCategories.map((e) => (
                <li key={e.category} className="flex justify-between border-b border-black/5 dark:border-white/10 pb-1.5">
                  <span>{e.category}</span>
                  <span className="font-mono-num font-semibold">{formatMoney(e.amount, cur)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="glass-card rounded-3xl p-5">
          <h2 className="text-sm font-bold mb-3">Recent Payments Summary</h2>
          {report.recentPayments.length === 0 ? (
            <p className="text-xs text-slate-400">No payments recorded yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {report.recentPayments.map((p) => (
                <li key={p.id} className="flex justify-between border-b border-black/5 dark:border-white/10 pb-1.5">
                  <span>
                    {p.paymentMethod} · {toDateKey(p.paidAt)}
                  </span>
                  <span className="font-mono-num font-semibold text-emerald-600">
                    {formatMoney(p.amount, p.currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ReportsPage() {
  return (
    <AppShell title="Financial Reports">
      {({ business }) => <ReportsInner business={business} />}
    </AppShell>
  );
}
