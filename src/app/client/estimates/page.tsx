"use client";

import React from "react";
import { ClientShell } from "@/components/ClientShell";
import { StatusBadge } from "@/components/UiPrimitives";
import { formatMoney } from "@/lib/finance";

export default function ClientEstimatesPage() {
  return (
    <ClientShell title="Estimates & Quotations">
      {(data, reload) => {
        const decide = async (estimateId: string, decision: "accepted" | "rejected") => {
          await fetch("/api/client-portal", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "estimate_decision", estimateId, decision }),
          });
          await reload();
        };

        return data.estimates.length === 0 ? (
          <div className="glass-card border rounded-xl p-8 text-center text-xs text-slate-400">
            No estimates received yet.
          </div>
        ) : (
          <div className="glass-card rounded-3xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b bg-white/40 dark:bg-white/5 text-slate-500 uppercase">
                  <th className="py-3 px-5">Estimate #</th>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/10">
                {data.estimates.map((e) => (
                  <tr key={e.id}>
                    <td className="py-3 px-5 font-mono font-semibold">{e.estimateNumber}</td>
                    <td className="py-3 px-4">{e.title || "—"}</td>
                    <td className="py-3 px-4 text-right font-mono-num">
                      {formatMoney(e.grandTotal || 0, e.currency)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={e.status || "sent"} />
                    </td>
                    <td className="py-3 px-5 text-right space-x-2">
                      {["draft", "sent", "viewed"].includes(e.status || "") && (
                        <>
                          <button
                            type="button"
                            onClick={() => decide(e.id!, "accepted")}
                            className="px-2.5 py-1 text-white bg-emerald-600 rounded font-semibold"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => decide(e.id!, "rejected")}
                            className="px-2.5 py-1 text-rose-600 border border-rose-200 rounded font-semibold"
                          >
                            Decline
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }}
    </ClientShell>
  );
}
