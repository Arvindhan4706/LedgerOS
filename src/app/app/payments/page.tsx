"use client";

import React, { useEffect, useState } from "react";
import { CreditCard } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { AlertBanner, EmptyState, StatusBadge } from "@/components/UiPrimitives";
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
  paymentType: string;
  status: string;
  paidAt: string;
}

function PaymentsInner({ business }: { business: ActiveBusiness }) {
  const [payments, setPayments] = useState<PaymentRow[]>([]);

  useEffect(() => {
    fetch(`/api/payments?businessId=${business.id}`)
      .then((r) => r.json())
      .then((d) => setPayments(d.payments || []));
  }, [business.id]);

  return (
    <div className="space-y-5">
      <AlertBanner
        variant="info"
        message="Online payment gateways (Stripe, Razorpay, PayPal) verify transactions exclusively via signed server-side webhooks. Configure provider keys in Environment / Settings."
      />

      {payments.length === 0 ? (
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
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-5 text-right">Status</th>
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
                  <td className="py-3 px-4 text-right font-mono-num font-semibold">
                    {formatMoney(p.amount, p.currency)}
                  </td>
                  <td className="py-3 px-5 text-right">
                    <StatusBadge status={p.status} />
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
