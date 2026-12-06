"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Plus, Printer, UserPlus } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { AlertBanner, KpiCard, StatusBadge } from "@/components/UiPrimitives";
import { ClientTasksPanel } from "@/components/ClientTasksPanel";
import { formatMoney } from "@/lib/finance";
import { toDateKey, todayKey } from "@/lib/date";

function ClientProfileInner({
  business,
  clientId,
}: {
  business: ActiveBusiness;
  clientId: string;
}) {
  const [data, setData] = useState<{
    client: Record<string, string>;
    invoices: Array<Record<string, string>>;
    estimates: Array<Record<string, string>>;
    payments: Array<Record<string, string>>;
    metrics: {
      totalInvoiced: string;
      totalReceived: string;
      outstandingBalance: string;
      overdueAmount: string;
    };
  } | null>(null);
  const [tab, setTab] = useState<"invoices" | "estimates" | "payments" | "tasks" | "statement">("invoices");
  const [inviteMsg, setInviteMsg] = useState("");

  const inviteClient = async () => {
    const res = await fetch(`/api/clients/${clientId}/invite`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ businessId: business.id }),
    });
    const d = await res.json();
    if (res.ok) {
      setInviteMsg(`Client Portal Invite Link: ${d.inviteUrl}`);
    } else {
      setInviteMsg(d.error || "Failed to generate invite");
    }
  };

  useEffect(() => {
    fetch(`/api/clients/${clientId}?businessId=${business.id}`)
      .then((r) => r.json())
      .then((d) => setData(d));
  }, [clientId, business.id]);

  if (!data?.client) return <div className="p-8 text-xs text-slate-400">Loading client profile...</div>;

  const c = data.client;
  const cur = c.currency || business.defaultCurrency || "";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/app/clients" className="p-2 rounded-lg border border-black/10 dark:border-white/15">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold">{c.companyName || c.name}</h2>
              <StatusBadge status={c.status || "active"} />
            </div>
            <p className="text-xs text-slate-500">
              {c.email || "No email"} {c.phone ? `· ${c.phone}` : ""} {c.taxId ? `· Tax ID: ${c.taxId}` : ""}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={inviteClient}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#8b6b4a] dark:text-[#d6b38a] bg-indigo-50 rounded-lg"
          >
            <UserPlus className="w-3.5 h-3.5" /> Invite to Portal
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("statement");
              setTimeout(() => window.print(), 100);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-black/10 dark:border-white/15 glass-card rounded-lg"
          >
            <Printer className="w-3.5 h-3.5" /> Print Statement
          </button>
          <Link
            href="/app/invoices/new"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold btn-espresso rounded-full"
          >
            <Plus className="w-4 h-4" /> Create Invoice
          </Link>
        </div>
      </div>

      {inviteMsg && <AlertBanner variant="info" message={inviteMsg} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Total Invoiced" value={formatMoney(data.metrics.totalInvoiced, cur)} />
        <KpiCard label="Total Received" value={formatMoney(data.metrics.totalReceived, cur)} />
        <KpiCard label="Outstanding Balance" value={formatMoney(data.metrics.outstandingBalance, cur)} />
        <KpiCard label="Overdue Amount" value={formatMoney(data.metrics.overdueAmount, cur)} />
      </div>

      <div className="glass-card rounded-3xl overflow-hidden">
        <div className="flex border-b border-black/10 dark:border-white/15 px-4">
          {(["invoices", "estimates", "payments", "tasks", "statement"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-4 py-3 text-xs font-semibold capitalize border-b-2 ${
                tab === t
                  ? "border-indigo-700 text-[#8b6b4a] dark:text-[#d6b38a]"
                  : "border-transparent text-slate-500"
              }`}
            >
              {t === "statement" ? "Client Statement" : t}
            </button>
          ))}
        </div>

        <div className="p-5">
          {tab === "tasks" && (
            <ClientTasksPanel businessId={business.id} clientId={clientId} />
          )}

          {tab === "invoices" && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-slate-500 border-b border-black/10 dark:border-white/15">
                  <th className="py-2">Invoice #</th>
                  <th className="py-2">Due Date</th>
                  <th className="py-2 text-right">Amount</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/10">
                {data.invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-2.5 font-mono font-semibold">
                      <Link href={`/app/invoices/${inv.id}`} className="text-[#8b6b4a] dark:text-[#d6b38a] hover:underline">
                        {inv.invoiceNumber}
                      </Link>
                    </td>
                    <td className="py-2.5">{toDateKey(inv.dueDate)}</td>
                    <td className="py-2.5 text-right font-mono-num">
                      {formatMoney(inv.grandTotal || 0, inv.currency)}
                    </td>
                    <td className="py-2.5 text-right">
                      <StatusBadge status={inv.status || "draft"} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "estimates" && (
            <div className="text-xs text-slate-500">
              {data.estimates.length} estimate(s) recorded for this client.
            </div>
          )}

          {tab === "payments" && (
            <div className="text-xs text-slate-500">
              {data.payments.length} payment(s) recorded for this client.
            </div>
          )}

          {tab === "statement" && (
            <div className="space-y-4 text-xs">
              <div className="flex justify-between border-b pb-3">
                <div>
                  <div className="font-bold text-sm">Statement of Account</div>
                  <div className="text-slate-500">From {business.name} to {c.companyName || c.name}</div>
                </div>
                <div className="text-right">
                  <div>Date: {todayKey()}</div>
                  <div className="font-bold">
                    Balance Due: {formatMoney(data.metrics.outstandingBalance, cur)}
                  </div>
                </div>
              </div>
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b text-slate-500">
                    <th className="py-2">Date</th>
                    <th className="py-2">Document</th>
                    <th className="py-2 text-right">Invoiced</th>
                    <th className="py-2 text-right">Paid</th>
                    <th className="py-2 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2 tabular-nums">{toDateKey(inv.issueDate)}</td>
                      <td className="py-2 font-mono">{inv.invoiceNumber}</td>
                      <td className="py-2 text-right font-mono-num">{formatMoney(inv.grandTotal || 0, inv.currency)}</td>
                      <td className="py-2 text-right font-mono-num text-emerald-600">{formatMoney(inv.amountPaid || 0, inv.currency)}</td>
                      <td className="py-2 text-right font-mono-num font-semibold">{formatMoney(inv.balanceDue || 0, inv.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ClientProfilePage() {
  const params = useParams<{ id: string }>();
  return (
    <AppShell title="Client Profile">
      {({ business }) => <ClientProfileInner business={business} clientId={params.id} />}
    </AppShell>
  );
}
