"use client";

import React, { useState } from "react";
import QRCode from "qrcode";
import { Copy, Check, ExternalLink, CreditCard, ShieldCheck, Zap } from "lucide-react";
import { Modal, AlertBanner } from "@/components/UiPrimitives";
import { ActionButton } from "@/components/ui/action-button";
import { buildUpiUri, extractUpiId, formatMoney } from "@/lib/finance";

export interface PayInvoiceTarget {
  id: string;
  invoiceNumber: string;
  currency: string;
  grandTotal: string;
  balanceDue: string;
  paymentInstructions?: string | null;
}

interface PayInvoiceModalProps {
  open: boolean;
  onClose: () => void;
  invoice: PayInvoiceTarget | null;
  businessName: string;
  defaultPaymentInstructions?: string | null;
  /** Either authenticated client portal endpoint or public share token endpoint */
  mode: "client_portal" | "share_token";
  shareToken?: string;
  onSubmitted: () => void;
}

export function PayInvoiceModal({
  open,
  onClose,
  invoice,
  businessName,
  defaultPaymentInstructions,
  mode,
  shareToken,
  onSubmitted,
}: PayInvoiceModalProps) {
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [copied, setCopied] = useState(false);
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string | null>(null);
  const [providers, setProviders] = useState<{ razorpay: boolean; stripe: boolean }>({
    razorpay: false,
    stripe: false,
  });
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  React.useEffect(() => {
    if (invoice && open) {
      setAmount(Number(invoice.balanceDue || 0).toFixed(2));
      setReferenceNumber("");
      setNotes("");
      setFeedback(null);
      setCopied(false);
      fetch("/api/payments/providers")
        .then((r) => (r.ok ? r.json() : null))
        .then((p) => {
          if (p) setProviders({ razorpay: Boolean(p.razorpay), stripe: Boolean(p.stripe) });
        })
        .catch(() => {});
    }
  }, [invoice, open]);

  const loadRazorpayScript = () =>
    new Promise<boolean>((resolve) => {
      if (typeof window === "undefined") return resolve(false);
      if ((window as unknown as { Razorpay?: unknown }).Razorpay) return resolve(true);
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  const handleAutomatedCheckout = async (provider: "razorpay" | "stripe") => {
    if (!invoice) return;
    setFeedback(null);
    const body =
      mode === "share_token" && shareToken
        ? { provider, shareToken, amount }
        : { provider, invoiceId: invoice.id, amount };

    const res = await fetch("/api/payments/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data.error || `Could not start ${provider} checkout.`;
      setFeedback({ type: "error", msg });
      throw new Error(msg);
    }

    if (provider === "stripe" && data.checkoutUrl) {
      window.location.href = data.checkoutUrl;
      return;
    }

    const loaded = await loadRazorpayScript();
    if (!loaded) {
      const msg = "Could not load Razorpay Checkout script. Please check your connection.";
      setFeedback({ type: "error", msg });
      throw new Error(msg);
    }

    const RazorpayCtor = (window as unknown as {
      Razorpay: new (opts: Record<string, unknown>) => { open: () => void };
    }).Razorpay;

    await new Promise<void>((resolve, reject) => {
      const rzp = new RazorpayCtor({
        key: data.keyId,
        amount: data.amount,
        currency: data.currency,
        name: data.businessName || businessName,
        description: `Invoice ${data.invoiceNumber}`,
        order_id: data.orderId,
        prefill: data.clientEmail ? { email: data.clientEmail } : undefined,
        theme: { color: "#24211e" },
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await fetch("/api/payments/verify-razorpay", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ...(mode === "share_token" && shareToken
                  ? { shareToken }
                  : { invoiceId: invoice.id }),
                ...resp,
                amount,
              }),
            });
            const vData = await verifyRes.json().catch(() => ({}));
            if (!verifyRes.ok) {
              const msg = vData.error || "Payment verification failed.";
              setFeedback({ type: "error", msg });
              reject(new Error(msg));
              return;
            }
            setFeedback({ type: "success", msg: "Payment verified and applied automatically!" });
            onSubmitted();
            setTimeout(() => onClose(), 1000);
            resolve();
          } catch (e) {
            reject(e);
          }
        },
        modal: {
          ondismiss: () => resolve(),
        },
      });
      rzp.open();
    });
  };

  React.useEffect(() => {
    if (!invoice || !open) {
      setUpiQrDataUrl(null);
      return;
    }
    const instr = invoice.paymentInstructions || defaultPaymentInstructions || "";
    const id = invoice.currency === "INR" ? extractUpiId(instr) : null;
    const amt = Number(amount || invoice.balanceDue || 0);
    if (!id || amt <= 0) {
      setUpiQrDataUrl(null);
      return;
    }
    const uri = buildUpiUri({
      upiId: id,
      payeeName: businessName || "LedgerOS",
      amount: amt,
      note: `Invoice ${invoice.invoiceNumber}`,
    });
    let cancelled = false;
    QRCode.toDataURL(uri, { width: 180, margin: 1 })
      .then((url) => {
        if (!cancelled) setUpiQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setUpiQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [invoice, open, amount, businessName, defaultPaymentInstructions]);

  if (!invoice) return null;

  const instructions = invoice.paymentInstructions || defaultPaymentInstructions || "";
  const upiId = invoice.currency === "INR" ? extractUpiId(instructions) : null;
  const numericAmount = Number(amount || invoice.balanceDue || 0);
  const upiLink =
    upiId && numericAmount > 0
      ? buildUpiUri({
          upiId,
          payeeName: businessName || "LedgerOS",
          amount: numericAmount,
          note: `Invoice ${invoice.invoiceNumber}`,
        })
      : null;

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = async () => {
    setFeedback(null);
    if (!referenceNumber.trim()) {
      const msg = "Please enter the transaction / UTR reference number.";
      setFeedback({ type: "error", msg });
      throw new Error(msg);
    }
    const endpoint =
      mode === "share_token" && shareToken ? `/api/portal/${shareToken}` : "/api/client-portal";
    const payload =
      mode === "share_token"
        ? {
            action: "submit_payment",
            amount,
            paymentMethod,
            referenceNumber: referenceNumber.trim(),
            notes: notes.trim() || undefined,
          }
        : {
            action: "submit_payment",
            invoiceId: invoice.id,
            amount,
            paymentMethod,
            referenceNumber: referenceNumber.trim(),
            notes: notes.trim() || undefined,
          };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data.error || "Could not submit payment confirmation.";
      setFeedback({ type: "error", msg });
      throw new Error(msg);
    }

    setFeedback({
      type: "success",
      msg: "Payment submitted! The studio will verify and update your balance shortly.",
    });
    onSubmitted();
    setTimeout(() => onClose(), 1200);
  };

  return (
    <Modal open={open} onClose={onClose} title={`Pay Invoice ${invoice.invoiceNumber}`}>
      <div className="space-y-4 text-xs">
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-3.5 flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-500">Balance Due</div>
            <div className="text-lg font-bold font-mono-num text-[#8b6b4a] dark:text-[#d6b38a]">
              {formatMoney(invoice.balanceDue, invoice.currency)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-500">Total</div>
            <div className="font-mono-num font-semibold">
              {formatMoney(invoice.grandTotal, invoice.currency)}
            </div>
          </div>
        </div>

        {(providers.razorpay || providers.stripe) && (
          <div className="rounded-2xl border border-[#8b6b4a]/30 bg-[#8b6b4a]/5 p-3.5 space-y-2">
            <div className="font-semibold text-[#1f1c19] dark:text-[#f5f2ed] flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[#8b6b4a]" /> Instant Online Payment (Auto-Verified)
            </div>
            <div className="flex flex-wrap gap-2">
              {providers.razorpay && (
                <ActionButton
                  idleText={`Pay via Razorpay (${formatMoney(numericAmount, invoice.currency)})`}
                  loadingText="Opening Razorpay..."
                  successText="Paid!"
                  errorText="Checkout Failed"
                  onClick={() => handleAutomatedCheckout("razorpay")}
                  className="flex-1 py-2 px-3 rounded-xl bg-[#24211e] hover:bg-[#3a3530] text-white font-semibold"
                />
              )}
              {providers.stripe && (
                <ActionButton
                  idleText={`Pay via Stripe (${formatMoney(numericAmount, invoice.currency)})`}
                  loadingText="Redirecting..."
                  successText="Redirecting..."
                  errorText="Checkout Failed"
                  onClick={() => handleAutomatedCheckout("stripe")}
                  className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
                />
              )}
            </div>
          </div>
        )}

        {upiLink && (
          <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5" /> Pay via GPay / PhonePe / Any UPI (0% Fee)
              </div>
              <button
                type="button"
                onClick={() => handleCopy(upiId!)}
                className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300 font-medium hover:underline"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copied ? "Copied" : upiId}
              </button>
            </div>
            {upiQrDataUrl && (
              <div className="flex flex-col items-center gap-1.5 py-2 bg-white rounded-xl border border-emerald-500/15">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={upiQrDataUrl}
                  alt={`UPI QR code to pay ${formatMoney(numericAmount, "INR")}`}
                  className="w-40 h-40"
                />
                <span className="text-[10px] text-slate-500">
                  Scan with GPay, PhonePe, Paytm, or BHIM
                </span>
              </div>
            )}
            <a
              href={upiLink}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors"
            >
              Open UPI App ({formatMoney(numericAmount, "INR")}) <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {instructions && (
          <div className="rounded-2xl border border-black/10 dark:border-white/10 p-3 space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Payment Instructions
              </span>
              <button
                type="button"
                onClick={() => handleCopy(instructions)}
                className="text-[11px] text-[#8b6b4a] dark:text-[#d6b38a] font-medium hover:underline"
              >
                Copy Details
              </button>
            </div>
            <p className="text-[11px] text-slate-500 whitespace-pre-wrap">{instructions}</p>
          </div>
        )}

        {feedback && <AlertBanner variant={feedback.type} message={feedback.msg} />}

        <div className="border-t border-black/10 dark:border-white/10 pt-3 space-y-3">
          <div className="font-semibold flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#8b6b4a]" /> Confirm Payment Sent
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Amount Paid ({invoice.currency}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={Number(invoice.balanceDue)}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15 bg-transparent font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Payment Method *
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
              >
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Card">Card</option>
                <option value="Cash">Cash</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Transaction / UTR Reference # *
            </label>
            <input
              type="text"
              placeholder="e.g. 435612345678"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15 bg-transparent font-mono"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Note (optional)
            </label>
            <input
              type="text"
              placeholder="Any extra detail for the studio"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15"
            >
              Cancel
            </button>
            <ActionButton
              idleText="I Have Paid — Submit Proof"
              loadingText="Submitting..."
              successText="Submitted"
              errorText="Try Again"
              onClick={handleSubmit}
              className="px-4 py-1.5 rounded-lg btn-espresso font-semibold"
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
