"use client";

import React from "react";
import Link from "next/link";
import { ClientShell } from "@/components/ClientShell";
import { KpiCard, StatusBadge } from "@/components/UiPrimitives";
import { formatMoney } from "@/lib/finance";

export default function ClientOverviewPage() {
  return (
    <ClientShell title="Client Portal Overview">
      {(data) => {
        const unpaid = data.invoices.filter((i) => Number(i.balanceDue) > 0 && !["void", "cancelled"].includes(i.status || ""));
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <KpiCard label="Active Projects" value={String(data.projects.length)} />
              <KpiCard label="Open Invoices" value={String(unpaid.length)} />
              <KpiCard label="Estimates" value={String(data.estimates.length)} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="glass-card rounded-3xl p-5 space-y-3">
                <div className="flex justify-between items-center">
                  <h2 className="text-sm font-bold">My Projects</h2>
                  <Link href="/client/projects" className="text-xs text-[#8b6b4a] dark:text-[#d6b38a] font-semibold">
                    View all
                  </Link>
                </div>
                {data.projects.length === 0 ? (
                  <p className="text-xs text-slate-400">No projects assigned yet.</p>
                ) : (
                  <ul className="space-y-2.5 text-xs">
                    {data.projects.slice(0, 4).map((p) => (
                      <li key={String(p.id)} className="flex justify-between items-center border-b pb-2">
                        <Link href={`/client/projects/${p.id}`} className="font-semibold text-[#8b6b4a] dark:text-[#d6b38a] hover:underline">
                          {String(p.name)}
                        </Link>
                        <StatusBadge status={String(p.status)} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="glass-card rounded-3xl p-5 space-y-3">
                <div className="flex justify-between items-center">
                  <h2 className="text-sm font-bold">Recent Invoices</h2>
                  <Link href="/client/invoices" className="text-xs text-[#8b6b4a] dark:text-[#d6b38a] font-semibold">
                    View all
                  </Link>
                </div>
                {data.invoices.length === 0 ? (
                  <p className="text-xs text-slate-400">No invoices yet.</p>
                ) : (
                  <ul className="space-y-2.5 text-xs">
                    {data.invoices.slice(0, 4).map((inv) => (
                      <li key={inv.id} className="flex justify-between items-center border-b pb-2">
                        <span className="font-mono font-semibold">{inv.invoiceNumber}</span>
                        <span className="font-mono-num">{formatMoney(inv.grandTotal || 0, inv.currency)}</span>
                        <StatusBadge status={inv.status || "sent"} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        );
      }}
    </ClientShell>
  );
}
