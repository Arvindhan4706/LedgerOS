"use client";

import React from "react";
import { ClientShell } from "@/components/ClientShell";
import { StatusBadge } from "@/components/UiPrimitives";
import { formatMoney } from "@/lib/finance";

export default function ClientPaymentsPage() {
  return (
    <ClientShell title="Payment History">
      {(data) =>
        data.payments.length === 0 ? (
          <div className="glass-card border rounded-xl p-8 text-center text-xs text-slate-400">
            No payments recorded yet.
          </div>
        ) : (
          <div className="glass-card rounded-3xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b bg-white/40 dark:bg-white/5 text-slate-500 uppercase">
                  <th className="py-3 px-5">Date</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/10">
                {data.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-5 tabular-nums">{String(p.paidAt).slice(0, 10)}</td>
                    <td className="py-3 px-4">{p.paymentMethod}</td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-emerald-600">
                      {formatMoney(p.amount || 0, p.currency)}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <StatusBadge status={p.status || "completed"} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      }
    </ClientShell>
  );
}
