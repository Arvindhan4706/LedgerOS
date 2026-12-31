"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CreditCard } from "lucide-react";
import { StatusBadge } from "@/components/UiPrimitives";
import { PayInvoiceModal } from "@/components/PayInvoiceModal";
import { formatMoney } from "@/lib/finance";

export default function ClientPortalPage() {
  const params = useParams<{ type: string; token: string }>();
  const [data, setData] = useState<{
    type: "invoice" | "estimate";
    invoice?: Record<string, string>;
    estimate?: Record<string, string>;
    business?: { name: string; email: string | null; defaultPaymentInstructions?: string | null };
    client?: { name: string; companyName: string | null };
    items: Array<Record<string, string>>;
  } | null>(null);
  const [err, setErr] = useState("");
  const [payOpen, setPayOpen] = useState(false);

  const load = async () => {
    const res = await fetch(`/api/portal/${params.token}`);
    if (!res.ok) {
      setErr("This secure portal link is invalid or has expired.");
      return;
    }
    setData(await res.json());
  };

  useEffect(() => {
    load();
  }, [params.token]);

  const handleEstimateDecision = async (action: "accept_estimate" | "reject_estimate") => {
    await fetch(`/api/portal/${params.token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    load();
  };

  if (err) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f6f8] p-4">
        <div className="bg-white border rounded-xl p-8 text-sm text-rose-600">{err}</div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f6f8] text-xs text-slate-500">
        Loading secure client portal...
      </div>
    );
  }

  const doc = data.invoice || data.estimate!;

  return (
    <div className="min-h-screen bg-[#f6f6f8] py-10 px-4 text-slate-900">
      <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-sm p-8 space-y-6">
        <div className="flex flex-wrap justify-between items-start gap-4 border-b border-slate-200 pb-5">
          <div>
            <div className="text-lg font-bold">{data.business?.name}</div>
            <div className="text-xs text-slate-500">{data.business?.email}</div>
          </div>
          <div className="text-right space-y-1">
            <div className="text-xs font-bold uppercase text-[#8b6b4a] dark:text-[#d6b38a]">
              {data.type === "invoice" ? "Invoice" : "Estimate"}
            </div>
            <div className="text-lg font-bold font-mono-num">
              {doc.invoiceNumber || doc.estimateNumber}
            </div>
            <StatusBadge status={doc.status || "sent"} />
          </div>
        </div>

        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 text-left">Description</th>
              <th className="py-2 text-right">Qty</th>
              <th className="py-2 text-right">Unit Price</th>
              <th className="py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.items.map((it, idx) => (
              <tr key={idx}>
                <td className="py-2.5">{it.description}</td>
                <td className="py-2.5 text-right font-mono-num">{it.quantity}</td>
                <td className="py-2.5 text-right font-mono-num">
                  {formatMoney(it.unitPrice || 0, doc.currency)}
                </td>
                <td className="py-2.5 text-right font-mono-num font-semibold">
                  {formatMoney(it.lineTotal || 0, doc.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border-t border-slate-200 pt-4 flex flex-wrap justify-between items-center gap-4">
          <div className="text-xs text-slate-500">
            {data.type === "estimate" && ["sent", "viewed"].includes(doc.status || "") && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleEstimateDecision("accept_estimate")}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg"
                >
                  Approve Estimate
                </button>
                <button
                  type="button"
                  onClick={() => handleEstimateDecision("reject_estimate")}
                  className="px-4 py-2 text-xs font-semibold text-rose-600 border border-rose-200 rounded-lg"
                >
                  Decline
                </button>
              </div>
            )}
            {data.type === "invoice" &&
              Number(doc.balanceDue || 0) > 0 &&
              !["void", "cancelled", "paid"].includes(doc.status || "") && (
                <button
                  type="button"
                  onClick={() => setPayOpen(true)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-[#24211e] hover:bg-[#3a3530] rounded-full shadow-sm"
                >
                  <CreditCard className="w-4 h-4" /> Pay Now ({formatMoney(doc.balanceDue || 0, doc.currency)})
                </button>
              )}
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500">
              {data.type === "invoice" ? "Balance Due / Grand Total" : "Grand Total"}
            </div>
            <div className="text-xl font-bold font-mono-num text-[#8b6b4a] dark:text-[#d6b38a]">
              {formatMoney(
                data.type === "invoice" ? doc.balanceDue || doc.grandTotal || 0 : doc.grandTotal || 0,
                doc.currency
              )}
            </div>
          </div>
        </div>
      </div>

      {data.type === "invoice" && data.invoice && (
        <PayInvoiceModal
          open={payOpen}
          onClose={() => setPayOpen(false)}
          invoice={{
            id: data.invoice.id || "",
            invoiceNumber: data.invoice.invoiceNumber || "",
            currency: data.invoice.currency || "INR",
            grandTotal: data.invoice.grandTotal || "0",
            balanceDue: data.invoice.balanceDue || "0",
            paymentInstructions: data.invoice.paymentInstructions,
          }}
          businessName={data.business?.name || "Studio"}
          defaultPaymentInstructions={data.business?.defaultPaymentInstructions}
          mode="share_token"
          shareToken={params.token}
          onSubmitted={load}
        />
      )}
    </div>
  );
}
