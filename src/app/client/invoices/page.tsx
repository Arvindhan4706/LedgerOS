"use client";

import React, { useState } from "react";
import { CreditCard, Download } from "lucide-react";
import { ClientShell } from "@/components/ClientShell";
import { StatusBadge } from "@/components/UiPrimitives";
import { PayInvoiceModal, type PayInvoiceTarget } from "@/components/PayInvoiceModal";
import { formatMoney } from "@/lib/finance";

export default function ClientInvoicesPage() {
  const [payingInvoice, setPayingInvoice] = useState<PayInvoiceTarget | null>(null);

  return (
    <ClientShell title="My Invoices">
      {(data) =>
        data.invoices.length === 0 ? (
          <div className="glass-card border rounded-xl p-8 text-center text-xs text-slate-400">
            No invoices yet.
          </div>
        ) : (
          <>
          <div className="glass-card rounded-3xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b bg-white/40 dark:bg-white/5 text-slate-500 uppercase">
                  <th className="py-3 px-5">Invoice #</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Balance Due</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/10">
                {data.invoices.map((inv) => {
                  const canPay =
                    Number(inv.balanceDue || 0) > 0 &&
                    !["void", "cancelled", "paid"].includes(inv.status || "");
                  return (
                  <tr key={inv.id}>
                    <td className="py-3 px-5 font-mono font-semibold">{inv.invoiceNumber}</td>
                    <td className="py-3 px-4 tabular-nums">{String(inv.dueDate).slice(0, 10)}</td>
                    <td className="py-3 px-4 text-right font-mono-num">
                      {formatMoney(inv.grandTotal || 0, inv.currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold">
                      {formatMoney(inv.balanceDue || 0, inv.currency)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={inv.status || "sent"} />
                    </td>
                    <td className="py-3 px-5 text-right">
                      <div className="inline-flex items-center gap-3">
                        {canPay && (
                          <button
                            type="button"
                            onClick={() =>
                              setPayingInvoice({
                                id: inv.id || "",
                                invoiceNumber: inv.invoiceNumber || "",
                                currency: inv.currency || "INR",
                                grandTotal: inv.grandTotal || "0",
                                balanceDue: inv.balanceDue || "0",
                                paymentInstructions: inv.paymentInstructions,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full btn-espresso text-[11px] font-semibold"
                          >
                            <CreditCard className="w-3 h-3" /> Pay Now
                          </button>
                        )}
                        <a
                          href={`/api/client-portal?pdfInvoiceId=${inv.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#8b6b4a] dark:text-[#d6b38a] font-semibold hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" /> PDF
                        </a>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PayInvoiceModal
            open={Boolean(payingInvoice)}
            onClose={() => setPayingInvoice(null)}
            invoice={payingInvoice}
            businessName={data.freelancer?.name || "Studio"}
            defaultPaymentInstructions={
              (data.freelancer as { defaultPaymentInstructions?: string | null } | undefined)
                ?.defaultPaymentInstructions
            }
            mode="client_portal"
            onSubmitted={() => {
              if (typeof window !== "undefined") window.location.reload();
            }}
          />
          </>
        )
      }
    </ClientShell>
  );
}
