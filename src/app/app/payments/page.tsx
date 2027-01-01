"use client";

import React, { useEffect, useState } from "react";
import { CreditCard } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { AlertBanner, EmptyState, StatusBadge } from "@/components/UiPrimitives";
import { ActionButton } from "@/components/ui/action-button";
import { LoadingPill } from "@/components/ui/spinner";
import { getCached, setCached } from "@/lib/client-cache";
import { formatMoney } from "@/lib/finance";
import { toDateKey } from "@/lib/date";

interface PaymentRow {
  id: string;
  invoiceNumber: string | null;
  clientName: string | null;
  amount: string;
  currency: string;
  paymentMethod: string;
  provider: string | null;
  referenceNumber: string | null;
  paymentType: string;
  status: string;
  paidAt: string;
}

function PaymentsInner({ business }: { business: ActiveBusiness }) {
  const cacheKey = `payments:${business.id}`;
  const [payments, setPayments] = useState<PaymentRow[]>(() => getCached<PaymentRow[]>(cacheKey) ?? []);
  const [loading, setLoading] = useState(() => getCached<PaymentRow[]>(cacheKey) === undefined);

  const load = () => {
    fetch(`/api/payments?businessId=${business.id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const list = d.payments || [];
        setPayments(list);
        setCached(cacheKey, list);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    const interval = setInterval(refreshIfVisible, 15_000);
    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [business.id]);

  const handleVerify = async (paymentId: string, action: "approve" | "reject") => {
    const res = await fetch("/api/payments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ businessId: business.id, paymentId, action }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "Action failed");
    }
    load();
  };

  return (
    <div className="space-y-5">
      <AlertBanner
        variant="info"
        message="Auto-updates live every 15s and when you return to this tab. Razorpay payments settle automatically via webhook; manual UPI / bank transfer submissions appear below for Confirm / Reject."
      />

      {loading && payments.length === 0 ? (
        <LoadingPill label="Loading payments..." />
      ) : payments.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="w-5 h-5" />}
          title="No payments recorded yet"
          description="Record partial, full, or advance payments directly on any invoice."
        />
      ) : (
        <div className="glass-card rounded-3xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/10 dark:border-white/15 bg-white/40 dark:bg-white/5 text-[11px] uppercase text-slate-500">
                <th className="py-3 px-5">Date</th>
                <th className="py-3 px-4">Invoice</th>
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4">Reference</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-5 text-right">Status / Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/10">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-5 text-xs tabular-nums">
                    {toDateKey(p.paidAt)}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs">{p.invoiceNumber || "Advance"}</td>
                  <td className="py-3 px-4">{p.clientName || "—"}</td>
                  <td className="py-3 px-4 text-xs">{p.paymentMethod}</td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-500">
                    {p.referenceNumber || "—"}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num font-semibold">
                    {formatMoney(p.amount, p.currency)}
                  </td>
                  <td className="py-3 px-5 text-right">
                    {p.status === "pending_verification" ? (
                      <div className="inline-flex items-center gap-1.5">
                        <ActionButton
                          idleText="Confirm"
                          loadingText="Confirming..."
                          successText="Confirmed"
                          toastOnSuccess="Payment confirmed and applied to invoice."
                          onClick={() => handleVerify(p.id, "approve")}
                          className="px-2.5 py-1 text-[11px] font-semibold rounded-full bg-emerald-600 hover:bg-emerald-700 text-white"
                        />
                        <ActionButton
                          idleText="Reject"
                          loadingText="Rejecting..."
                          successText="Rejected"
                          toastOnSuccess="Payment marked as rejected."
                          onClick={() => handleVerify(p.id, "reject")}
                          className="px-2.5 py-1 text-[11px] font-semibold rounded-full border border-rose-200 text-rose-600 hover:bg-rose-50"
                        />
                      </div>
                    ) : (
                      <StatusBadge status={p.status} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function PaymentsPage() {
  return (
    <AppShell title="Payments">
      {({ business }) => <PaymentsInner business={business} />}
    </AppShell>
  );
}
