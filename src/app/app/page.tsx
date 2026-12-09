"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Receipt,
  Zap,
  Users,
  ArrowUpRight,
  Bell,
  Download,
  Plus,
  Clock,
  Send,
} from "lucide-react";
import { AppShell, type ActiveBusiness, type SessionUser } from "@/components/AppShell";
import { EmptyState, Modal, StatusBadge } from "@/components/UiPrimitives";
import { ClockWidget } from "@/components/ClockWidget";
import { ClockWidgetCollection } from "@/components/widgets/ClockWidgetCollection";
import { formatMoney } from "@/lib/finance";
import { dateKeyAfter, toDateKey, todayKey } from "@/lib/date";

interface ReportData {
  currency: string;
  kpis: {
    totalIncome: string;
    totalExpenses: string;
    netProfit: string;
    totalInvoiced: string;
    totalCollected: string;
    outstandingPayments: string;
    overdueAmount: string;
    paidCount: number;
    unpaidCount: number;
    overdueCount: number;
    totalClients: number;
  };
  monthlySeries: Array<{ month: string; income: string; expenses: string }>;
  recentInvoices: Array<{
    id: string;
    invoiceNumber: string;
    clientName: string;
    dueDate: string;
    grandTotal: string;
    currency: string;
    status: string;
  }>;
  calendarEvents: Array<{
    id: string;
    date: string;
    type: string;
    title: string;
    amount: string;
    currency: string;
    href: string;
  }>;
}

function DashboardInner({ user, business }: { user: SessionUser; business: ActiveBusiness }) {
  const router = useRouter();
  const [range, setRange] = useState("12m");
  const [chartMode, setChartMode] = useState<"bars" | "line">("bars");
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

  // Quick Invoice Modal
  const [quickOpen, setQuickOpen] = useState(false);
  const [clients, setClients] = useState<Array<{ id: string; name: string; companyName: string | null }>>([]);
  const [qClientId, setQClientId] = useState("");
  const [qDesc, setQDesc] = useState("");
  const [qPrice, setQPrice] = useState("");

  const load = async (r = range) => {
    setLoading(true);
    const now = new Date();
    let from = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    if (r === "30d") from = new Date(now.getTime() - 30 * 86400000);
    if (r === "90d") from = new Date(now.getTime() - 90 * 86400000);
    if (r === "ytd") from = new Date(now.getFullYear(), 0, 1);

    const [repRes, cliRes] = await Promise.all([
      fetch(
        `/api/reports?businessId=${business.id}&from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(now.toISOString())}`
      ),
      fetch(`/api/clients?businessId=${business.id}`),
    ]);
    if (repRes.ok) setData(await repRes.json());
    if (cliRes.ok) setClients((await cliRes.json()).clients || []);
    setLoading(false);
  };

  useEffect(() => {
    load(range);
  }, [business.id, range]);

  const handleQuickInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const issueDate = todayKey();
    const dueDate = dateKeyAfter(business.defaultPaymentTermsDays ?? 14);
    const res = await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessId: business.id,
        clientId: qClientId,
        issueDate,
        dueDate,
        currency: business.defaultCurrency || "USD",
        items: [
          {
            description: qDesc,
            quantity: 1,
            unitPrice: qPrice,
            taxRate: business.defaultTaxRate || "0",
          },
        ],
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setQuickOpen(false);
      router.push(`/app/invoices/${d.invoice.id}`);
    }
  };

  const currency = data?.currency || business.defaultCurrency || "";

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 animate-pulse">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-36 rounded-3xl glass-card" />
        ))}
      </div>
    );
  }

  const hasAnyData =
    data &&
    (Number(data.kpis.totalInvoiced) > 0 ||
      Number(data.kpis.totalExpenses) > 0 ||
      Number(data.kpis.totalIncome) > 0 ||
      data.kpis.totalClients > 0);

  const totalInvoicedNum = Number(data?.kpis.totalInvoiced || 0);
  const totalCollectedNum = Number(data?.kpis.totalCollected || 0);
  const collectionPct =
    totalInvoicedNum > 0 ? Math.min(100, Math.round((totalCollectedNum / totalInvoicedNum) * 100)) : 0;

  const totalInvoiceCount =
    (data?.kpis.paidCount || 0) + (data?.kpis.unpaidCount || 0) + (data?.kpis.overdueCount || 0);
  const paidCountPct = totalInvoiceCount > 0 ? Math.round(((data?.kpis.paidCount || 0) / totalInvoiceCount) * 100) : 0;
  const pendingCountPct =
    totalInvoiceCount > 0 ? Math.round(((data?.kpis.unpaidCount || 0) / totalInvoiceCount) * 100) : 0;
  const overdueCountPct =
    totalInvoiceCount > 0 ? Math.max(0, 100 - paidCountPct - pendingCountPct) : 0;

  const nextEvent = data?.calendarEvents?.[0] || null;
  const pendingInvoices = (data?.recentInvoices || []).filter(
    (inv) => inv.status !== "paid" && inv.status !== "void"
  );

  return (
    <div className="space-y-6">
      {/* Editorial Greeting Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-editorial text-3xl sm:text-4xl font-medium tracking-tight text-[#1f1c19] dark:text-[#f5f2ed]">
            Hii, {user.fullName || business.ownerName || "User"}!
          </h2>
          <p className="text-xs text-[#5c554e] dark:text-[#b7afa6] mt-1">
            Track freelance revenue, invoices, and client activity for{" "}
            <span className="font-semibold text-[#1f1c19] dark:text-[#f5f2ed]">{business.name}</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="px-3.5 py-2 text-xs font-medium glass-pill rounded-full text-[#24211e] dark:text-[#f5f2ed] focus:outline-none"
          >
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="ytd">Year to Date</option>
            <option value="12m">Last 12 Months</option>
          </select>
          <button
            type="button"
            onClick={() => setQuickOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold glass-pill rounded-full text-[#8b6b4a] dark:text-[#d6b38a] hover:bg-white/80 dark:hover:bg-white/15 transition-colors"
          >
            <Zap className="w-3.5 h-3.5" /> Quick Invoice
          </button>
        </div>
      </div>

      {!hasAnyData && (
        <EmptyState
          icon={<Receipt className="w-5 h-5" />}
          title="Welcome to LedgerOS"
          description="Your workspace starts completely clean with zero fabricated records. Add your first client or create an invoice to begin."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/app/clients"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold glass-pill rounded-full text-[#24211e] dark:text-[#f5f2ed]"
              >
                <Users className="w-3.5 h-3.5" /> Add Client
              </Link>
              <Link
                href="/app/invoices/new"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold btn-espresso rounded-full"
              >
                Create Invoice
              </Link>
            </div>
          }
        />
      )}

      {data && (
        <>
          {/* 4-Column Hybrid KPI Row (Featured Dark Card + 3 Frosted Glass Cards) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="glass-dark rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-white/75">Overall Revenue</p>
                  <p className="text-2xl font-bold font-mono-num text-white mt-1.5">
                    {formatMoney(data.kpis.totalInvoiced, currency)}
                  </p>
                </div>
                <Link
                  href="/app/invoices"
                  title="View all invoices"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white shrink-0 transition-colors"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px] font-medium">
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-200">
                  Paid: {data.kpis.paidCount}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-200">
                  Pending: {data.kpis.unpaidCount}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-200">
                  Overdue: {data.kpis.overdueCount}
                </span>
              </div>
            </div>

            <div className="glass-card rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-[#5c554e] dark:text-[#b7afa6]">Collected Income</p>
                  <p className="text-2xl font-bold font-mono-num text-[#1f1c19] dark:text-[#f5f2ed] mt-1.5">
                    {formatMoney(data.kpis.totalIncome, currency)}
                  </p>
                </div>
                <Link
                  href="/app/income"
                  title="View income"
                  className="w-8 h-8 rounded-full border border-black/10 dark:border-white/15 hover:bg-white/60 dark:hover:bg-white/10 flex items-center justify-center shrink-0 transition-colors"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
              <p className="text-xs text-[#5c554e] dark:text-[#b7afa6]">
                {data.kpis.paidCount} paid invoice(s) settled
              </p>
            </div>

            <div className="glass-card rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-[#5c554e] dark:text-[#b7afa6]">Outstanding Balance</p>
                  <p className="text-2xl font-bold font-mono-num text-[#1f1c19] dark:text-[#f5f2ed] mt-1.5">
                    {formatMoney(data.kpis.outstandingPayments, currency)}
                  </p>
                </div>
                <Link
                  href="/app/payments"
                  title="View payments"
                  className="w-8 h-8 rounded-full border border-black/10 dark:border-white/15 hover:bg-white/60 dark:hover:bg-white/10 flex items-center justify-center shrink-0 transition-colors"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
              <p className="text-xs text-[#5c554e] dark:text-[#b7afa6]">
                {data.kpis.unpaidCount} awaiting settlement
              </p>
            </div>

            <div className="glass-card rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-[#5c554e] dark:text-[#b7afa6]">Net Profit</p>
                  <p className="text-2xl font-bold font-mono-num text-[#1f1c19] dark:text-[#f5f2ed] mt-1.5">
                    {formatMoney(data.kpis.netProfit, currency)}
                  </p>
                </div>
                <Link
                  href="/app/reports"
                  title="View financial reports"
                  className="w-8 h-8 rounded-full border border-black/10 dark:border-white/15 hover:bg-white/60 dark:hover:bg-white/10 flex items-center justify-center shrink-0 transition-colors"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
              <p className="text-xs text-[#5c554e] dark:text-[#b7afa6]">
                Expenses: {formatMoney(data.kpis.totalExpenses, currency)}
              </p>
            </div>
          </section>

          {/* Middle Bento Row: Analytics + Upcoming Reminder + Collection Target Ring */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Income & Invoice Analytics */}
            <div className="lg:col-span-6 glass-card rounded-3xl p-6 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="font-editorial text-xl font-medium text-[#1f1c19] dark:text-[#f5f2ed]">
                    Income &amp; Expense Analytics
                  </h3>
                  <p className="text-[11px] text-[#5c554e] dark:text-[#b7afa6]">
                    Realized income vs recorded expenses
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 p-1 rounded-full glass-pill text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setChartMode("bars")}
                    className={`px-3 py-1 rounded-full transition-colors ${chartMode === "bars"
                      ? "bg-[#24211e] text-white dark:bg-white dark:text-[#1f1c19]"
                      : "text-[#5c554e] dark:text-[#b7afa6]"
                      }`}
                  >
                    Bars
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode("line")}
                    className={`px-3 py-1 rounded-full transition-colors ${chartMode === "line"
                      ? "bg-[#24211e] text-white dark:bg-white dark:text-[#1f1c19]"
                      : "text-[#5c554e] dark:text-[#b7afa6]"
                      }`}
                  >
                    Trend
                  </button>
                </div>
              </div>

              {data.monthlySeries.length === 0 ? (
                <div className="h-40 flex items-center justify-center text-xs text-[#5c554e] dark:text-[#b7afa6] border border-dashed border-black/15 dark:border-white/15 rounded-2xl">
                  No income or expense activity recorded yet.
                </div>
              ) : chartMode === "bars" ? (
                <div className="space-y-4">
                  <div
                    className="grid gap-3 pt-2"
                    style={{ gridTemplateColumns: `repeat(${data.monthlySeries.length}, minmax(0, 1fr))` }}
                  >
                    {(() => {
                      const maxVal = Math.max(
                        1,
                        ...data.monthlySeries.flatMap((m) => [Number(m.income), Number(m.expenses)])
                      );
                      return data.monthlySeries.map((m) => (
                        <div key={m.month} className="flex flex-col items-center gap-1.5">
                          <div className="h-36 flex items-end gap-1.5">
                            <div
                              title={`Income: ${formatMoney(m.income, currency)}`}
                              style={{ height: `${Math.max(10, Math.round((Number(m.income) / maxVal) * 132))}px` }}
                              className="w-3.5 sm:w-4 rounded-full bg-[#24211e] dark:bg-[#f5f2ed]"
                            />
                            <div
                              title={`Expenses: ${formatMoney(m.expenses, currency)}`}
                              style={{ height: `${Math.max(10, Math.round((Number(m.expenses) / maxVal) * 132))}px` }}
                              className="w-3.5 sm:w-4 rounded-full striped-bar border border-black/15 dark:border-white/25"
                            />
                          </div>
                          <span className="text-[11px] font-mono text-[#5c554e] dark:text-[#b7afa6]">
                            {m.month}
                          </span>
                        </div>
                      ));
                    })()}
                  </div>
                  <div className="flex items-center gap-4 text-[11px] text-[#5c554e] dark:text-[#b7afa6]">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#24211e] dark:bg-[#f5f2ed]" /> Income
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full striped-bar border border-black/20 dark:border-white/25" /> Expenses
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {(() => {
                    const maxVal = Math.max(
                      1,
                      ...data.monthlySeries.flatMap((m) => [Number(m.income), Number(m.expenses)])
                    );
                    const n = Math.max(1, data.monthlySeries.length - 1);
                    const incPoints = data.monthlySeries
                      .map((m, idx) => `${(idx / n) * 280 + 10},${110 - (Number(m.income) / maxVal) * 90}`)
                      .join(" ");
                    const expPoints = data.monthlySeries
                      .map((m, idx) => `${(idx / n) * 280 + 10},${110 - (Number(m.expenses) / maxVal) * 90}`)
                      .join(" ");
                    return (
                      <svg viewBox="0 0 300 120" className="w-full h-36 overflow-visible">
                        <polyline
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          className="text-[#24211e] dark:text-[#f5f2ed]"
                          points={incPoints}
                        />
                        <polyline
                          fill="none"
                          stroke="#8b6b4a"
                          strokeWidth="2"
                          strokeDasharray="4 4"
                          points={expPoints}
                        />
                      </svg>
                    );
                  })()}
                  <div className="flex justify-between text-[11px] font-mono text-[#5c554e] dark:text-[#b7afa6]">
                    {data.monthlySeries.map((m) => (
                      <span key={m.month}>{m.month}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Upcoming Reminder */}
            <div className="lg:col-span-3 glass-card rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#8b6b4a]/15 text-[#8b6b4a] dark:text-[#d6b38a]">
                  {nextEvent ? "Due Soon" : "All Clear"}
                </span>
                <Bell className="w-4 h-4 text-[#5c554e] dark:text-[#b7afa6]" />
              </div>

              {nextEvent ? (
                <div className="space-y-3">
                  <div>
                    <h3 className="font-editorial text-lg font-medium text-[#1f1c19] dark:text-[#f5f2ed]">
                      Upcoming Reminder
                    </h3>
                    <p className="text-xs text-[#5c554e] dark:text-[#b7afa6] mt-1">{nextEvent.title}</p>
                  </div>
                  <div className="rounded-2xl bg-white/55 dark:bg-white/5 border border-black/8 dark:border-white/10 px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <span className="text-[#5c554e] dark:text-[#b7afa6] tabular-nums">{toDateKey(nextEvent.date)}</span>
                    <span className="font-mono-num font-semibold text-[#1f1c19] dark:text-[#f5f2ed]">
                      {formatMoney(nextEvent.amount, nextEvent.currency)}
                    </span>
                  </div>
                </div>
              ) : (
                <div>
                  <h3 className="font-editorial text-lg font-medium text-[#1f1c19] dark:text-[#f5f2ed]">
                    Upcoming Reminder
                  </h3>
                  <p className="text-xs text-[#5c554e] dark:text-[#b7afa6] mt-1">
                    No upcoming due invoices or scheduled follow-ups right now.
                  </p>
                </div>
              )}

              <Link
                href={nextEvent ? nextEvent.href : "/app/calendar"}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-full btn-espresso text-xs font-semibold"
              >
                <Send className="w-3.5 h-3.5" /> {nextEvent ? "Open & Remind" : "View Calendar"}
              </Link>
            </div>

            {/* Monthly Collection Ring */}
            <div className="lg:col-span-3 glass-card rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-editorial text-lg font-medium text-[#1f1c19] dark:text-[#f5f2ed]">
                  Collection Rate
                </h3>
                <span className="text-xs font-mono-num text-[#5c554e] dark:text-[#b7afa6]">
                  {formatMoney(data.kpis.totalInvoiced, currency)}
                </span>
              </div>

              <div className="flex items-center gap-4">
                <div className="relative w-20 h-20 shrink-0">
                  <svg viewBox="0 0 36 36" className="w-20 h-20 -rotate-90">
                    <circle
                      cx="18"
                      cy="18"
                      r="15.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.5"
                      className="text-black/10 dark:text-white/10"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="15.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.5"
                      strokeDasharray={`${collectionPct}, 100`}
                      strokeLinecap="round"
                      className="text-[#24211e] dark:text-[#f5f2ed]"
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center text-sm font-bold font-mono-num">
                    {collectionPct}%
                  </div>
                </div>
                <ul className="space-y-1.5 text-[11px] text-[#5c554e] dark:text-[#b7afa6]">
                  <li className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#24211e] dark:bg-[#f5f2ed]" />
                    Paid ({data.kpis.paidCount})
                  </li>
                  <li className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#8b6b4a]" />
                    Pending ({data.kpis.unpaidCount})
                  </li>
                  <li className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    Overdue ({data.kpis.overdueCount})
                  </li>
                </ul>
              </div>

              <a
                href={`/api/reports/export?businessId=${business.id}`}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-full glass-pill text-xs font-semibold text-[#1f1c19] dark:text-[#f5f2ed] hover:bg-white/80 dark:hover:bg-white/15 transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> Download Report
              </a>
            </div>
          </section>

          {/* Bottom Bento Row: Client Activity & Invoices + Semi-Circular Gauge + Dark Quick Action */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Client Activity & Invoices */}
            <div className="lg:col-span-5 glass-card rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <h3 className="font-editorial text-lg font-medium text-[#1f1c19] dark:text-[#f5f2ed]">
                  Client Activity &amp; Invoices
                </h3>
                <Link
                  href="/app/invoices/new"
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full glass-pill text-[11px] font-semibold hover:bg-white/80 dark:hover:bg-white/15 transition-colors"
                >
                  <Plus className="w-3 h-3" /> New
                </Link>
              </div>

              {data.recentInvoices.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#5c554e] dark:text-[#b7afa6]">
                  No invoices created yet.
                </div>
              ) : (
                <ul className="divide-y divide-black/5 dark:divide-white/10">
                  {data.recentInvoices.slice(0, 4).map((inv) => (
                    <li key={inv.id} className="py-2.5 flex items-center justify-between gap-3">
                      <Link href={`/app/invoices/${inv.id}`} className="min-w-0 hover:underline">
                        <div className="text-xs font-semibold truncate text-[#1f1c19] dark:text-[#f5f2ed]">
                          {inv.clientName} · {inv.invoiceNumber}
                        </div>
                        <div className="text-[11px] text-[#5c554e] dark:text-[#b7afa6] tabular-nums">
                          Due {toDateKey(inv.dueDate)}
                        </div>
                      </Link>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono-num font-semibold">
                          {formatMoney(inv.grandTotal, inv.currency)}
                        </span>
                        <StatusBadge status={inv.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Semi-Circular Collection Progress Gauge */}
            <div className="lg:col-span-3 glass-card rounded-3xl p-5 flex flex-col justify-between gap-3">
              <div>
                <h3 className="font-editorial text-lg font-medium text-[#1f1c19] dark:text-[#f5f2ed]">
                  Collection Progress
                </h3>
                <p className="text-[11px] text-[#5c554e] dark:text-[#b7afa6]">
                  Invoice settlement breakdown
                </p>
              </div>

              <div className="relative flex flex-col items-center justify-center pt-2">
                <svg viewBox="0 0 180 100" className="w-44 h-24">
                  <path
                    d="M 20 88 A 70 70 0 0 1 160 88"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="14"
                    strokeLinecap="round"
                    className="text-black/10 dark:text-white/10"
                  />
                  <path
                    d="M 20 88 A 70 70 0 0 1 160 88"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="14"
                    strokeLinecap="round"
                    strokeDasharray={`${Math.round((collectionPct / 100) * 220)} 220`}
                    className="text-[#24211e] dark:text-[#f5f2ed]"
                  />
                </svg>
                <div className="-mt-9 text-center">
                  <div className="text-2xl font-bold font-mono-num">{collectionPct}%</div>
                  <div className="text-[11px] text-[#5c554e] dark:text-[#b7afa6]">Collected</div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-[#5c554e] dark:text-[#b7afa6] pt-2">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#24211e] dark:bg-[#f5f2ed]" />
                  {paidCountPct}% Paid
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#8b6b4a]" />
                  {pendingCountPct}% Pend
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  {overdueCountPct}% Late
                </span>
              </div>
            </div>

            {/* Dark Quick Billing & Pending Summary */}
            <div className="lg:col-span-4 glass-dark rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.2em] text-white/60 font-semibold">
                    Quick Action
                  </span>
                  <h3 className="font-editorial text-xl font-medium text-white">Quick Billing</h3>
                </div>
                <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center text-white">
                  <Clock className="w-4 h-4" />
                </div>
              </div>

              {pendingInvoices.length > 0 ? (
                <div className="space-y-2">
                  {pendingInvoices.slice(0, 2).map((inv) => (
                    <Link
                      key={inv.id}
                      href={`/app/invoices/${inv.id}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 transition-colors text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">
                          {inv.invoiceNumber} · {inv.clientName}
                        </div>
                        <div className="text-[11px] text-white/65">
                          Due {toDateKey(inv.dueDate)}
                        </div>
                      </div>
                      <span className="font-mono-num font-semibold text-white shrink-0">
                        {formatMoney(inv.grandTotal, inv.currency)}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-white/70 leading-relaxed">
                  Issue a single-item invoice in seconds or open the full invoice builder for multi-line billing.
                </p>
              )}

              <button
                type="button"
                onClick={() => setQuickOpen(true)}
                className="w-full py-2.5 px-4 rounded-full bg-white text-[#1f1c19] text-xs font-semibold hover:bg-white/90 transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <Zap className="w-3.5 h-3.5" /> Create Quick Invoice
              </button>
            </div>
          </section>

          {/* Clock & Time Widget (switchable designs) */}
          <ClockWidget />
        </>
      )}

      <Modal open={quickOpen} onClose={() => setQuickOpen(false)} title="Quick Invoice">
        <form onSubmit={handleQuickInvoice} className="space-y-3 text-xs">
          <select
            required
            value={qClientId}
            onChange={(e) => setQClientId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/15 bg-white/70 dark:bg-white/5 focus:outline-none"
          >
            <option value="">Select client...</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.companyName || c.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Service Description *"
            value={qDesc}
            onChange={(e) => setQDesc(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/15 bg-white/70 dark:bg-white/5 focus:outline-none"
          />
          <input
            type="number"
            step="0.01"
            required
            placeholder={`Amount (${business.defaultCurrency || "Currency"}) *`}
            value={qPrice}
            onChange={(e) => setQPrice(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-2xl border border-black/10 dark:border-white/15 bg-white/70 dark:bg-white/5 focus:outline-none"
          />
          <button type="submit" className="w-full py-2.5 font-semibold btn-espresso rounded-full">
            Create Quick Invoice
          </button>
        </form>
      </Modal>

      <ClockWidgetCollection businessId={business.id} />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <AppShell>
      {({ user, business }) => <DashboardInner user={user} business={business} />}
    </AppShell>
  );
}
