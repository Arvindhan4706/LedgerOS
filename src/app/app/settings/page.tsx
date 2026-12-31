"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell, type ActiveBusiness, type SessionUser } from "@/components/AppShell";
import { AlertBanner } from "@/components/UiPrimitives";

function SettingsInner({
  user,
  business,
}: {
  user: SessionUser;
  business: ActiveBusiness;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"business" | "saved_notes" | "account">("business");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Business Profile, Tax & PDF Branding
  const [bizName, setBizName] = useState(business.name);
  const [ownerName, setOwnerName] = useState(business.ownerName || "");
  const [bizCurrency, setBizCurrency] = useState(business.defaultCurrency || "");
  const [brandColor, setBrandColor] = useState(business.brandColor || "#4338CA");
  const [taxLabel, setTaxLabel] = useState(business.taxLabel || "");
  const [defaultTaxRate, setDefaultTaxRate] = useState(business.defaultTaxRate || "");
  const [taxRegNo, setTaxRegNo] = useState(business.taxRegistrationNumber || "");
  const [bizPrefix, setBizPrefix] = useState(business.invoicePrefix || "");
  const [bizFormat, setBizFormat] = useState(business.invoiceNumberFormat || "");
  const [bizTerms, setBizTerms] = useState(
    business.defaultPaymentTermsDays !== null ? String(business.defaultPaymentTermsDays) : ""
  );
  const [defaultPaymentInstructions, setDefaultPaymentInstructions] = useState(
    business.defaultPaymentInstructions || ""
  );
  const [defaultInvoiceFooter, setDefaultInvoiceFooter] = useState(
    business.defaultInvoiceFooter || ""
  );

  // Saved Notes
  const [notes, setNotes] = useState<
    Array<{ id: string; title: string; category: string; content: string }>
  >([]);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteCat, setNoteCat] = useState<"notes" | "payment_instructions" | "terms">("notes");
  const [noteContent, setNoteContent] = useState("");

  useEffect(() => {
    if (tab === "saved_notes") {
      fetch(`/api/saved-notes?businessId=${business.id}`)
        .then((r) => r.json())
        .then((d) => setNotes(d.notes || []));
    }
  }, [tab, business.id]);

  const saveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    const res = await fetch(`/api/businesses/${business.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: bizName,
        ownerName: ownerName || null,
        defaultCurrency: bizCurrency || undefined,
        brandColor,
        taxLabel: taxLabel || null,
        defaultTaxRate: defaultTaxRate || null,
        taxRegistrationNumber: taxRegNo || null,
        invoicePrefix: bizPrefix || null,
        invoiceNumberFormat: bizFormat || null,
        defaultPaymentTermsDays: bizTerms ? Number(bizTerms) : null,
        defaultPaymentInstructions: defaultPaymentInstructions || null,
        defaultInvoiceFooter: defaultInvoiceFooter || null,
      }),
    });
    if (res.ok) {
      try {
        window.sessionStorage.removeItem("ledgeros:auth-context");
      } catch {
        // ignore storage errors
      }
      setMsg("Business & branding settings saved. Refreshing workspace...");
      router.refresh();
    } else setErr("Failed to save settings.");
  };

  const addSavedNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/saved-notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessId: business.id,
        title: noteTitle,
        category: noteCat,
        content: noteContent,
      }),
    });
    if (res.ok) {
      setNoteTitle("");
      setNoteContent("");
      const d = await (await fetch(`/api/saved-notes?businessId=${business.id}`)).json();
      setNotes(d.notes || []);
    }
  };

  const deleteNote = async (id: string) => {
    await fetch(`/api/saved-notes?id=${id}&businessId=${business.id}`, { method: "DELETE" });
    setNotes(notes.filter((n) => n.id !== id));
  };

  const deleteAccount = async () => {
    if (!confirm("Delete your account and all data permanently?")) return;
    const res = await fetch("/api/auth/account", { method: "DELETE" });
    if (res.ok) router.push("/");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 border-b border-black/10 dark:border-white/15 pb-2">
        {(
          [
            ["business", "Business, Tax & Branding"],
            ["saved_notes", "Saved Invoice Notes"],
            ["account", "Backup & Account"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setTab(k);
              setMsg("");
              setErr("");
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${
              tab === k
                ? "bg-[#24211e] dark:bg-[#f2ece4] dark:text-[#1c1917] text-white"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {msg && <AlertBanner variant="success" message={msg} />}
      {err && <AlertBanner variant="error" message={err} />}

      {tab === "business" && (
        <form
          onSubmit={saveBusiness}
          className="max-w-2xl glass-card rounded-3xl p-6 space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold mb-1">Business / Freelancer Name</label>
              <input
                type="text"
                required
                value={bizName}
                onChange={(e) => setBizName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Owner Name</label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Default Currency (ISO)</label>
              <input
                type="text"
                value={bizCurrency}
                onChange={(e) => setBizCurrency(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">PDF Brand Color</label>
              <input
                type="color"
                value={brandColor}
                onChange={(e) => setBrandColor(e.target.value)}
                className="w-full h-9 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Tax Label (e.g. GST, VAT)</label>
              <input
                type="text"
                value={taxLabel}
                onChange={(e) => setTaxLabel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Default Tax Rate (%)</label>
              <input
                type="number"
                step="0.01"
                value={defaultTaxRate}
                onChange={(e) => setDefaultTaxRate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Tax Registration #</label>
              <input
                type="text"
                value={taxRegNo}
                onChange={(e) => setTaxRegNo(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Invoice Prefix</label>
              <input
                type="text"
                value={bizPrefix}
                onChange={(e) => setBizPrefix(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Invoice Number Format</label>
              <input
                type="text"
                value={bizFormat}
                onChange={(e) => setBizFormat(e.target.value)}
                placeholder="{PREFIX}-{YYYY}-{SEQ}"
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Payment Terms (Days)</label>
              <input
                type="number"
                value={bizTerms}
                onChange={(e) => setBizTerms(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Default Payment Instructions</label>
            <textarea
              rows={2}
              value={defaultPaymentInstructions}
              onChange={(e) => setDefaultPaymentInstructions(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Default PDF Footer</label>
            <input
              type="text"
              value={defaultInvoiceFooter}
              onChange={(e) => setDefaultInvoiceFooter(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
          </div>
          <button type="submit" className="px-4 py-2 font-semibold btn-espresso rounded-full">
            Save Settings
          </button>
        </form>
      )}

      {tab === "saved_notes" && (
        <div className="max-w-2xl space-y-5 text-xs">
          <form
            onSubmit={addSavedNote}
            className="glass-card rounded-3xl p-5 space-y-3"
          >
            <h3 className="text-sm font-bold">Save Reusable Invoice Note</h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Note Title (e.g. Standard Bank Details)"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
              />
              <select
                value={noteCat}
                onChange={(e) => setNoteCat(e.target.value as typeof noteCat)}
                className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
              >
                <option value="notes">Client Note</option>
                <option value="payment_instructions">Payment Instructions</option>
                <option value="terms">Terms & Conditions</option>
              </select>
            </div>
            <textarea
              rows={3}
              required
              placeholder="Note content..."
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
            <button type="submit" className="px-4 py-2 font-semibold btn-espresso rounded-full">
              Save Note
            </button>
          </form>

          <div className="glass-card rounded-3xl p-5 space-y-2">
            {notes.length === 0 ? (
              <p className="text-slate-400">No saved notes yet.</p>
            ) : (
              notes.map((n) => (
                <div key={n.id} className="flex justify-between items-start border-b pb-2">
                  <div>
                    <div className="font-semibold">{n.title}</div>
                    <div className="text-slate-500">{n.content}</div>
                  </div>
                  <button type="button" onClick={() => deleteNote(n.id)} className="text-rose-600 font-semibold">
                    Delete
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "account" && (
        <div className="max-w-2xl glass-card rounded-3xl p-5 space-y-4 text-xs">
          <h3 className="text-sm font-bold">Complete Data Backup & Account</h3>
          <div className="flex flex-wrap gap-3">
            <a
              href="/api/auth/account"
              className="px-4 py-2 font-semibold border border-black/10 dark:border-white/15 rounded-lg"
            >
              Download Full Backup (JSON)
            </a>
            <button
              type="button"
              onClick={deleteAccount}
              className="px-4 py-2 font-semibold text-white bg-rose-600 rounded-lg"
            >
              Delete Account
            </button>
          </div>
          <div className="text-slate-500">Signed in as {user.email}</div>
        </div>
      )}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <AppShell title="Settings">
      {({ user, business }) => <SettingsInner user={user} business={business} />}
    </AppShell>
  );
}
