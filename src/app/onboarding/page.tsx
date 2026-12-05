"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertBanner } from "@/components/UiPrimitives";

export default function OnboardingPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [defaultCurrency, setDefaultCurrency] = useState("");
  const [taxLabel, setTaxLabel] = useState("");
  const [defaultTaxRate, setDefaultTaxRate] = useState("");
  const [invoicePrefix, setInvoicePrefix] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name.trim() || !defaultCurrency.trim()) {
      setError("Your Business/Freelancer Name and Default Currency code (e.g. USD, INR, EUR) are required.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/businesses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          ownerName: ownerName || undefined,
          email: email || undefined,
          defaultCurrency: defaultCurrency.trim().toUpperCase(),
          taxLabel: taxLabel || undefined,
          defaultTaxRate: defaultTaxRate || undefined,
          invoicePrefix: invoicePrefix || undefined,
          completeOnboarding: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save profile");
        return;
      }
      router.push("/app");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center py-12 px-4">
      <div className="w-full max-w-xl glass-card rounded-[32px] p-8 sm:p-10">
        <h1 className="font-editorial text-2xl font-medium">
          Set Up Your Personal Freelance Profile
        </h1>
        <p className="text-xs text-[#5c554e] mt-1 mb-6">
          No business defaults are pre-filled. Optional fields can be updated anytime in Settings.
        </p>

        {error && (
          <div className="mb-4">
            <AlertBanner variant="error" message={error} />
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold mb-1">Trading / Business Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-2.5 text-sm rounded-2xl border border-black/10 bg-white/70"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Default Currency (ISO) *</label>
              <input
                type="text"
                required
                maxLength={10}
                value={defaultCurrency}
                onChange={(e) => setDefaultCurrency(e.target.value.toUpperCase())}
                placeholder="USD, INR, EUR..."
                className="w-full px-4 py-2.5 text-sm rounded-2xl border border-black/10 bg-white/70 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Invoice Prefix (Optional)</label>
              <input
                type="text"
                value={invoicePrefix}
                onChange={(e) => setInvoicePrefix(e.target.value)}
                placeholder="e.g. INV"
                className="w-full px-4 py-2.5 text-sm rounded-2xl border border-black/10 bg-white/70 font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Owner Name (Optional)</label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full px-4 py-2.5 text-sm rounded-2xl border border-black/10 bg-white/70"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Business Email (Optional)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 text-sm rounded-2xl border border-black/10 bg-white/70"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Tax Label (Optional)</label>
              <input
                type="text"
                value={taxLabel}
                onChange={(e) => setTaxLabel(e.target.value)}
                placeholder="e.g. GST, VAT"
                className="w-full px-4 py-2.5 text-sm rounded-2xl border border-black/10 bg-white/70"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Default Tax % (Optional)</label>
              <input
                type="number"
                step="0.01"
                value={defaultTaxRate}
                onChange={(e) => setDefaultTaxRate(e.target.value)}
                className="w-full px-4 py-2.5 text-sm rounded-2xl border border-black/10 bg-white/70"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full btn-espresso py-3 text-sm font-semibold rounded-full disabled:opacity-50"
          >
            {saving ? "Creating Workspace..." : "Launch Owner Dashboard"}
          </button>
        </form>
      </div>
    </div>
  );
}
