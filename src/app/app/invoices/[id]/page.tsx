"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Download, Send, CreditCard, MessageCircle, Link2, Edit2 } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { AlertBanner, Modal, StatusBadge } from "@/components/UiPrimitives";
import { ActionButton } from "@/components/ui/action-button";
import { buildUpiUri, extractUpiId, formatMoney } from "@/lib/finance";

function InvoiceDetailInner({
  business,
  invoiceId,
}: {
  business: ActiveBusiness;
  invoiceId: string;
}) {
  const [data, setData] = useState<{
    invoice: Record<string, string>;
    client: Record<string, string> | null;
    items: Array<Record<string, string>>;
    payments: Array<Record<string, string>>;
  } | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "warning" | "error"; msg: string } | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("Bank Transfer");
  const [payRef, setPayRef] = useState("");

  const load = async () => {
    const res = await fetch(`/api/invoices/${invoiceId}?businessId=${business.id}`);
    if (res.ok) {
      const d = await res.json();
      setData(d);
      setPayAmount(d.invoice.balanceDue || "0");
    }
  };

  useEffect(() => {
    load();
  }, [invoiceId, business.id]);

  const handleSend = async () => {
    const res = await fetch(`/api/invoices/${invoiceId}/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ businessId: business.id }),
    });
    const d = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", msg: d.error || "Failed to send invoice" });
      return;
    }
    const emailMsg =
      d.emailDelivery?.status === "delivered"
        ? "Invoice email delivered."
        : `Shareable Payment Link ready (${d.shareUrl}). SMTP awaiting configuration.`;
    setFeedback({ type: d.emailDelivery?.status === "delivered" ? "success" : "warning", msg: emailMsg });
    load();
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessId: business.id,
        invoiceId,
        amount: payAmount,
        currency: data!.invoice.currency,
        paymentMethod: payMethod,
        referenceNumber: payRef || undefined,
        idempotencyKey: `ui-${invoiceId}-${Date.now()}`,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", msg: d.error || "Failed to record payment" });
      return;
    }
    setPayOpen(false);
    setFeedback({ type: "success", msg: "Payment recorded and added to your Income ledger." });
    load();
  };

  if (!data) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="glass-pill px-5 py-3 rounded-full inline-flex items-center gap-3 text-xs font-medium text-[#5c554e] dark:text-[#b7afa6] shadow-sm">
          <span className="w-4 h-4 rounded-full border-2 border-[#8b6b4a]/30 border-t-[#8b6b4a] animate-spin" />
          Loading invoice...
        </div>
      </div>
    );
  }

  const inv = data.invoice;
  const whatsappText = encodeURIComponent(
    `Hi ${data.client?.name || ""},\n\nHere is your invoice ${inv.invoiceNumber} from ${business.name} for ${formatMoney(inv.grandTotal || 0, inv.currency)} (Due: ${String(inv.dueDate).slice(0, 10)}).\n\nView & Pay Online: ${inv.paymentLinkUrl || ""}`
  );
  const whatsappUrl = data.client?.phone
    ? `https://wa.me/${data.client.phone.replace(/[^0-9]/g, "")}?text=${whatsappText}`
    : `https://wa.me/?text=${whatsappText}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/app/invoices" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <ArrowLeft className="w-4 h-4" /> Back to Invoices
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/invoices/${inv.id}/pdf?businessId=${business.id}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-black/10 dark:border-white/15 glass-card rounded-lg"
          >
            <Download className="w-3.5 h-3.5" /> PDF
          </a>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 border border-emerald-200 bg-emerald-50 rounded-lg"
          >
            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Share
          </a>
          <button
            type="button"
            onClick={handleSend}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-black/10 dark:border-white/15 glass-card rounded-lg"
          >
            <Send className="w-3.5 h-3.5" /> Send Email & Link
          </button>
          {!["void", "cancelled"].includes(inv.status || "") && (
            <Link
              href={`/app/invoices/${inv.id}/edit`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#8b6b4a] dark:text-[#d6b38a] border border-[#8b6b4a] dark:border-[#d6b38a] rounded-lg"
            >
              <Edit2 className="w-3.5 h-3.5" /> {inv.status === "draft" ? "Edit Draft" : "Edit Invoice"}
            </Link>
          )}
          <ActionButton
            idleText="Import to Estimate"
            loadingText="Creating Estimate..."
            successText="Estimate Created"
            errorText="Failed"
            toastOnSuccess="Invoice imported into a new Estimate."
            onClick={async () => {
              const res = await fetch(`/api/invoices/${inv.id}/convert-to-estimate`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ businessId: business.id }),
              });
              if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || "Failed to import invoice to estimate");
              }
              setFeedback({ type: "success", msg: "Invoice imported into a new Estimate (see Estimates page)." });
            }}
            className="px-3 py-1.5 text-xs font-semibold border border-black/10 dark:border-white/15 glass-card rounded-lg"
          />
          {inv.status === "draft" && (
            <ActionButton
              idleText="Make Visible in Client Portal"
              loadingText="Publishing..."
              successText="Visible in Portal"
              errorText="Publish Failed"
              toastOnSuccess="Invoice is now visible in the Client Portal."
              onClick={async () => {
                const res = await fetch(`/api/invoices/${invoiceId}/send`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ businessId: business.id }),
                });
                if (!res.ok) {
                  const err = await res.json().catch(() => ({}));
                  const msg = err.error || "Failed to publish invoice to Client Portal.";
                  setFeedback({ type: "error", msg });
                  throw new Error(msg);
                }
                setFeedback({ type: "success", msg: "Invoice is now visible in the Client Portal." });
                load();
              }}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
            />
          )}
          {Number(inv.balanceDue) > 0 && !["void", "cancelled"].includes(inv.status!) && (
            <button
              type="button"
              onClick={() => setPayOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold btn-espresso rounded-full"
            >
              <CreditCard className="w-3.5 h-3.5" /> Record Payment
            </button>
          )}
        </div>
      </div>

      {feedback && <AlertBanner variant={feedback.type} message={feedback.msg} />}

      {inv.paymentLinkUrl && (
        <div className="glass-card rounded-3xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
          <span className="flex items-center gap-2 text-slate-500 truncate">
            <Link2 className="w-4 h-4 text-[#8b6b4a] dark:text-[#d6b38a] shrink-0" />
            <span className="truncate font-mono">{inv.paymentLinkUrl}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(inv.paymentLinkUrl!);
              setFeedback({ type: "success", msg: "Client Portal & Payment Link copied to clipboard." });
            }}
            className="text-[#8b6b4a] dark:text-[#d6b38a] font-semibold shrink-0"
          >
            Copy Link
          </button>
        </div>
      )}

      {inv.currency === "INR" &&
        Number(inv.balanceDue) > 0 &&
        extractUpiId(inv.paymentInstructions || business.defaultPaymentInstructions) && (
          <div className="glass-card rounded-3xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-semibold text-[#1f1c19] dark:text-[#f5f2ed]">
                Pay via UPI (0% Fee)
              </div>
              <div className="text-[11px] text-[#5c554e] dark:text-[#b7afa6]">
                UPI ID: {extractUpiId(inv.paymentInstructions || business.defaultPaymentInstructions)} · Amount:{" "}
                {formatMoney(inv.balanceDue || 0, "INR")}
              </div>
            </div>
            <a
              href={buildUpiUri({
                upiId: extractUpiId(inv.paymentInstructions || business.defaultPaymentInstructions)!,
                payeeName: business.name,
                amount: inv.balanceDue || 0,
                note: `Invoice ${inv.invoiceNumber}`,
              })}
              className="px-4 py-2 rounded-full btn-espresso text-xs font-semibold"
            >
              Open UPI App
            </a>
          </div>
        )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 glass-card rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap justify-between items-start gap-4 border-b border-black/10 dark:border-white/15 pb-4">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl font-bold font-mono-num">{inv.invoiceNumber}</h2>
                <StatusBadge status={inv.status || "draft"} />
              </div>
              {inv.title && <p className="text-sm text-slate-500 mt-1">{inv.title}</p>}
            </div>
            <div className="text-right text-xs text-slate-500">
              <div>Issue: {String(inv.issueDate).slice(0, 10)}</div>
              <div>Due: {String(inv.dueDate).slice(0, 10)}</div>
            </div>
          </div>

          <div className="text-xs">
            <div className="text-[11px] font-semibold uppercase text-slate-400">Bill To</div>
            <div className="font-bold text-sm mt-0.5">{data.client?.companyName || data.client?.name}</div>
            <div className="text-slate-500">{data.client?.email}</div>
          </div>

          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-black/10 dark:border-white/15 text-slate-500">
                <th className="py-2 text-left">Description</th>
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-right">Unit Price</th>
                <th className="py-2 text-right">Tax %</th>
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/10">
              {data.items.map((it) => (
                <tr key={it.id}>
                  <td className="py-2.5">{it.description}</td>
                  <td className="py-2.5 text-right font-mono-num">{it.quantity}</td>
                  <td className="py-2.5 text-right font-mono-num">{formatMoney(it.unitPrice || 0, inv.currency)}</td>
                  <td className="py-2.5 text-right font-mono-num">{it.taxRate}%</td>
                  <td className="py-2.5 text-right font-mono-num font-semibold">{formatMoney(it.lineTotal || 0, inv.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border-t border-black/10 dark:border-white/15 pt-4 flex flex-col items-end space-y-1.5 text-xs">
            <div className="flex justify-between w-60">
              <span className="text-slate-500">Subtotal</span>
              <span className="font-mono-num">{formatMoney(inv.subtotal || 0, inv.currency)}</span>
            </div>
            {Number(inv.discountTotal) > 0 && (
              <div className="flex justify-between w-60 text-emerald-700 dark:text-emerald-400">
                <span>Discount</span>
                <span className="font-mono-num">-{formatMoney(inv.discountTotal || 0, inv.currency)}</span>
              </div>
            )}
            <div className="flex justify-between w-60">
              <span className="text-slate-500">Tax</span>
              <span className="font-mono-num">{formatMoney(inv.taxTotal || 0, inv.currency)}</span>
            </div>
            <div className="flex justify-between w-60 font-bold text-sm">
              <span>Grand Total</span>
              <span className="font-mono-num">{formatMoney(inv.grandTotal || 0, inv.currency)}</span>
            </div>
            <div className="flex justify-between w-60 text-emerald-600">
              <span>Amount Paid</span>
              <span className="font-mono-num">{formatMoney(inv.amountPaid || 0, inv.currency)}</span>
            </div>
            <div className="flex justify-between w-60 font-bold text-sm text-[#8b6b4a] dark:text-[#d6b38a] pt-1 border-t border-black/10 dark:border-white/15">
              <span>Balance Due</span>
              <span className="font-mono-num">{formatMoney(inv.balanceDue || 0, inv.currency)}</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-5">
          <div className="glass-card rounded-3xl p-5">
            <h3 className="text-sm font-bold mb-3">Payment History</h3>
            {data.payments.length === 0 ? (
              <p className="text-xs text-slate-400">No payments recorded yet.</p>
            ) : (
              <ul className="space-y-2.5 text-xs">
                {data.payments.map((p) => (
                  <li key={p.id} className="flex justify-between items-center border-b border-black/5 dark:border-white/10 pb-2">
                    <div>
                      <div className="font-semibold">{p.paymentMethod}</div>
                      <div className="text-[11px] text-slate-400">{String(p.paidAt).slice(0, 10)}</div>
                    </div>
                    <span className="font-mono-num font-bold text-emerald-600">
                      {formatMoney(p.amount || 0, p.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Record Payment">
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Amount ({inv.currency})</label>
            <input
              type="number"
              step="0.01"
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-black/10 dark:border-white/15 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Payment Method</label>
            <input
              type="text"
              required
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-black/10 dark:border-white/15"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Reference / Transaction ID</label>
            <input
              type="text"
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-black/10 dark:border-white/15"
            />
          </div>
          <button type="submit" className="w-full py-2 text-sm font-semibold btn-espresso rounded-full">
            Confirm Payment
          </button>
        </form>
      </Modal>
    </div>
  );
}

export default function InvoiceDetailPage() {
  const params = useParams<{ id: string }>();
  return (
    <AppShell title="Invoice Detail">
      {({ business }) => <InvoiceDetailInner business={business} invoiceId={params.id} />}
    </AppShell>
  );
}
