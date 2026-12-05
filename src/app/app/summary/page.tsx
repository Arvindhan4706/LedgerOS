"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  CheckCircle2,
  Plus,
  Trash2,
  UserCheck,
  UserPlus,
  ArrowUpRight,
  FileText,
} from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { AlertBanner } from "@/components/UiPrimitives";
import { formatMoney } from "@/lib/finance";
import type {
  AnalyzedClientBlock,
  ClientSuggestedAction,
} from "@/lib/summary-analyzer";

interface EditableClientBlock extends AnalyzedClientBlock {
  createProject: boolean;
  saved?: boolean;
}

interface AppliedResult {
  clientId: string;
  clientName: string;
  createdNewClient: boolean;
  projectId: string | null;
  invoiceId: string | null;
  invoiceNumber: string | null;
  estimateId: string | null;
  estimateNumber: string | null;
  expenseCount: number;
}

const FORMAT_EXAMPLE = `Client: Atelier Nord (Nord Studio)
Email: billing@ateliernord.example
Project: Brand Identity & Web Refresh
Due: 2026-12-20
- Brand Guidelines & Logo System: 1200
- Webflow Landing Implementation (15 hrs @ 80): 80
Expense: Stock Typography License - 95
Notes: Phase 1 approved during Friday call.

---

Client: Vespera Labs
Email: finance@vesperalabs.example
Project: Q4 Product UI Estimate
- Design System Audit (10 hrs @ 90)
- Interactive Prototype: 750
Notes: Send as an estimate for Q4 approval.`;

function SummaryAnalyzerInner({ business }: { business: ActiveBusiness }) {
  const [summaryText, setSummaryText] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [savingAll, setSavingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<EditableClientBlock[]>([]);
  const [applied, setApplied] = useState<AppliedResult[]>([]);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summaryText.trim()) return;
    setError(null);
    setApplied([]);
    setAnalyzing(true);
    try {
      const res = await fetch("/api/summary/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId: business.id, summaryText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to analyze summary.");
        return;
      }
      setProvider(data.provider || null);
      setBlocks(
        (data.clients || []).map((c: AnalyzedClientBlock) => ({
          ...c,
          createProject: Boolean(c.projectTitle),
        }))
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const updateBlock = (idx: number, patch: Partial<EditableClientBlock>) => {
    setBlocks((prev) => prev.map((b, i) => (i === idx ? { ...b, ...patch } : b)));
  };

  const saveClients = async (indices: number[]) => {
    const payloadClients = indices
      .map((i) => blocks[i])
      .filter((b): b is EditableClientBlock => Boolean(b))
      .map((b) => ({
        matchedClientId: b.matchedClientId,
        clientName: b.clientName,
        companyName: b.companyName,
        email: b.email || "",
        phone: b.phone || "",
        currency: b.currency || business.defaultCurrency || "USD",
        projectTitle: b.projectTitle,
        createProject: b.createProject,
        dueDate: b.dueDate,
        notes: b.notes,
        action: b.suggestedAction,
        lineItems: b.lineItems,
        expenses: b.expenses,
      }));

    if (payloadClients.length === 0) return;
    setError(null);
    setSavingAll(true);
    try {
      const res = await fetch("/api/summary/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId: business.id, clients: payloadClients }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save client records.");
        return;
      }
      setBlocks((prev) =>
        prev.map((b, i) => (indices.includes(i) ? { ...b, saved: true } : b))
      );
      setApplied((prev) => [...prev, ...(data.applied || [])]);
    } finally {
      setSavingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#8b6b4a] dark:text-[#d6b38a] font-semibold">
            Intelligent Intake
          </p>
          <h2 className="font-editorial text-3xl font-medium text-[#1f1c19] dark:text-[#f5f2ed]">
            Summary Analyzer
          </h2>
          <p className="text-xs text-[#5c554e] dark:text-[#b7afa6] mt-1">
            Paste any single or multi-client work summary. LedgerOS extracts each client&apos;s profile,
            project scope, line items, and expenses so you can review and save per client.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSummaryText(FORMAT_EXAMPLE)}
          className="px-3.5 py-2 rounded-full glass-pill text-xs font-semibold text-[#1f1c19] dark:text-[#f5f2ed]"
        >
          Load Format Example
        </button>
      </div>

      {error && <AlertBanner variant="error" message={error} />}

      <form onSubmit={handleAnalyze} className="glass-card rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-[#1f1c19] dark:text-[#f5f2ed]">
            Paste Summary / Meeting Notes / Billing Brief
          </label>
          <span className="text-[11px] text-[#5c554e] dark:text-[#b7afa6]">
            Separate multiple clients with <code>---</code> or <code>Client: Name</code>
          </span>
        </div>
        <textarea
          rows={8}
          required
          value={summaryText}
          onChange={(e) => setSummaryText(e.target.value)}
          placeholder="Example:
Client: Acme Studio
Email: accounts@acme.com
Project: Website Redesign
Due: 2026-12-20
- UI Design (12 hrs @ 75)
- Frontend Build: 1500
Expense: Domain Renewal - 25
Notes: Kickoff completed."
          className="w-full px-4 py-3 text-xs rounded-2xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 focus:outline-none font-mono"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-[#5c554e] dark:text-[#b7afa6]">
            Nothing is written to your database until you review and click Save.
          </span>
          <button
            type="submit"
            disabled={analyzing || !summaryText.trim()}
            className="btn-espresso inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {analyzing ? "Analyzing Summary..." : "Analyze Summary"}
          </button>
        </div>
      </form>

      {applied.length > 0 && (
        <div className="glass-card rounded-3xl p-5 space-y-3 border border-emerald-500/30">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4" />
            Saved {applied.length} client record set(s) to LedgerOS
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {applied.map((item, idx) => (
              <div
                key={`${item.clientId}-${idx}`}
                className="rounded-2xl bg-white/60 dark:bg-white/5 border border-black/8 dark:border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-[#1f1c19] dark:text-[#f5f2ed]">
                    {item.clientName}{" "}
                    <span className="text-[11px] font-normal text-[#5c554e] dark:text-[#b7afa6]">
                      ({item.createdNewClient ? "New client" : "Existing client"})
                    </span>
                  </div>
                  <div className="text-[11px] text-[#5c554e] dark:text-[#b7afa6]">
                    {item.invoiceNumber ? `Draft Invoice ${item.invoiceNumber}` : ""}
                    {item.estimateNumber ? `Draft Estimate ${item.estimateNumber}` : ""}
                    {item.projectId ? " · Project created" : ""}
                    {item.expenseCount > 0 ? ` · ${item.expenseCount} expense(s)` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    href={`/app/clients/${item.clientId}`}
                    className="px-2.5 py-1 rounded-full glass-pill text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    Client <ArrowUpRight className="w-3 h-3" />
                  </Link>
                  {item.invoiceId && (
                    <Link
                      href={`/app/invoices/${item.invoiceId}`}
                      className="px-2.5 py-1 rounded-full btn-espresso text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <FileText className="w-3 h-3" /> Invoice
                    </Link>
                  )}
                  {item.projectId && (
                    <Link
                      href={`/app/projects/${item.projectId}`}
                      className="px-2.5 py-1 rounded-full glass-pill text-[11px] font-semibold"
                    >
                      Project
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {blocks.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-editorial text-xl font-medium text-[#1f1c19] dark:text-[#f5f2ed]">
                Extracted Client Data ({blocks.length} client{blocks.length > 1 ? "s" : ""})
              </h3>
              {provider && (
                <p className="text-[11px] text-[#5c554e] dark:text-[#b7afa6]">
                  Analyzer mode: {provider === "gemini" ? "Gemini AI" : "Built-in Structured Analyzer"}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={savingAll || blocks.every((b) => b.saved)}
              onClick={() =>
                saveClients(blocks.map((_, i) => i).filter((i) => !blocks[i]?.saved))
              }
              className="btn-espresso px-5 py-2.5 rounded-full text-xs font-semibold disabled:opacity-50"
            >
              {savingAll ? "Saving..." : "Save All Clients' Data"}
            </button>
          </div>

          <div className="space-y-5">
            {blocks.map((block, idx) => {
              const computedTotal = block.lineItems.reduce(
                (sum, li) => sum + Number(li.quantity || 1) * Number(li.unitPrice || 0),
                0
              );
              return (
                <div key={idx} className="glass-card rounded-3xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/8 dark:border-white/10 pb-3">
                    <div className="flex items-center gap-2.5">
                      {block.matchStatus === "matched" ? (
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <UserCheck className="w-3 h-3" /> Matched Existing Client
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-semibold bg-[#8b6b4a]/15 text-[#8b6b4a] dark:text-[#d6b38a]">
                          <UserPlus className="w-3 h-3" /> New Client
                        </span>
                      )}
                      {block.saved && (
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500 text-white">
                          Saved
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={block.suggestedAction}
                        disabled={block.saved}
                        onChange={(e) =>
                          updateBlock(idx, {
                            suggestedAction: e.target.value as ClientSuggestedAction,
                          })
                        }
                        className="px-3 py-1.5 rounded-full glass-pill text-xs font-semibold focus:outline-none"
                      >
                        <option value="create_invoice">Create Draft Invoice</option>
                        <option value="create_estimate">Create Draft Estimate</option>
                        <option value="create_project">Create Project Only</option>
                        <option value="save_client_only">Save Client &amp; Notes Only</option>
                      </select>
                      <button
                        type="button"
                        disabled={block.saved || savingAll}
                        onClick={() => saveClients([idx])}
                        className="px-4 py-1.5 rounded-full btn-espresso text-xs font-semibold disabled:opacity-50"
                      >
                        {block.saved ? "Saved" : "Save This Client"}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Client Name *</label>
                      <input
                        type="text"
                        value={block.clientName}
                        onChange={(e) => updateBlock(idx, { clientName: e.target.value })}
                        className="w-full px-3 py-2 rounded-2xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Company</label>
                      <input
                        type="text"
                        value={block.companyName || ""}
                        onChange={(e) => updateBlock(idx, { companyName: e.target.value || null })}
                        className="w-full px-3 py-2 rounded-2xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Email</label>
                      <input
                        type="email"
                        value={block.email || ""}
                        onChange={(e) => updateBlock(idx, { email: e.target.value || null })}
                        className="w-full px-3 py-2 rounded-2xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Currency &amp; Due Date</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={block.currency}
                          onChange={(e) => updateBlock(idx, { currency: e.target.value.toUpperCase() })}
                          className="w-20 px-2.5 py-2 rounded-2xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 font-mono"
                        />
                        <input
                          type="date"
                          value={block.dueDate || ""}
                          onChange={(e) => updateBlock(idx, { dueDate: e.target.value || null })}
                          className="flex-1 px-2.5 py-2 rounded-2xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-semibold">Project / Title</label>
                        <label className="inline-flex items-center gap-1.5 text-[11px]">
                          <input
                            type="checkbox"
                            checked={block.createProject}
                            onChange={(e) => updateBlock(idx, { createProject: e.target.checked })}
                          />
                          Create Project record
                        </label>
                      </div>
                      <input
                        type="text"
                        value={block.projectTitle || ""}
                        onChange={(e) => updateBlock(idx, { projectTitle: e.target.value || null })}
                        placeholder="Optional project title..."
                        className="w-full px-3 py-2 rounded-2xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Extracted Notes</label>
                      <input
                        type="text"
                        value={block.notes}
                        onChange={(e) => updateBlock(idx, { notes: e.target.value })}
                        placeholder="Notes saved to client / invoice..."
                        className="w-full px-3 py-2 rounded-2xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5"
                      />
                    </div>
                  </div>

                  {/* Line Items */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8b6b4a]">
                        Line Items ({block.lineItems.length}) · Total{" "}
                        {formatMoney(computedTotal.toFixed(2), block.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateBlock(idx, {
                            lineItems: [
                              ...block.lineItems,
                              { description: "", quantity: "1", unitPrice: "0", taxRate: "0" },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full glass-pill text-[11px] font-semibold"
                      >
                        <Plus className="w-3 h-3" /> Add Item
                      </button>
                    </div>

                    {block.lineItems.length > 0 && (
                      <div className="space-y-2">
                        {block.lineItems.map((li, liIdx) => (
                          <div key={liIdx} className="grid grid-cols-12 gap-2 items-center text-xs">
                            <input
                              type="text"
                              placeholder="Item description"
                              value={li.description}
                              onChange={(e) => {
                                const next = [...block.lineItems];
                                next[liIdx] = { ...li, description: e.target.value };
                                updateBlock(idx, { lineItems: next });
                              }}
                              className="col-span-6 px-3 py-1.5 rounded-xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5"
                            />
                            <input
                              type="number"
                              step="0.01"
                              placeholder="Qty"
                              value={li.quantity}
                              onChange={(e) => {
                                const next = [...block.lineItems];
                                next[liIdx] = { ...li, quantity: e.target.value };
                                updateBlock(idx, { lineItems: next });
                              }}
                              className="col-span-2 px-2.5 py-1.5 rounded-xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 font-mono-num"
                            />
                            <input
                              type="number"
                              step="0.01"
                              placeholder="Unit price"
                              value={li.unitPrice}
                              onChange={(e) => {
                                const next = [...block.lineItems];
                                next[liIdx] = { ...li, unitPrice: e.target.value };
                                updateBlock(idx, { lineItems: next });
                              }}
                              className="col-span-3 px-2.5 py-1.5 rounded-xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 font-mono-num"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(idx, {
                                  lineItems: block.lineItems.filter((_, i) => i !== liIdx),
                                })
                              }
                              className="col-span-1 p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {block.expenses.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-black/8 dark:border-white/10">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8b6b4a]">
                        Detected Expenses ({block.expenses.length})
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {block.expenses.map((ex, exIdx) => (
                          <span
                            key={exIdx}
                            className="inline-flex items-center gap-2 px-3 py-1 rounded-full glass-pill text-[11px]"
                          >
                            {ex.description}:{" "}
                            <strong className="font-mono-num">
                              {formatMoney(ex.amount, block.currency)}
                            </strong>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(idx, {
                                  expenses: block.expenses.filter((_, i) => i !== exIdx),
                                })
                              }
                              className="text-rose-600"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function SummaryAnalyzerPage() {
  return (
    <AppShell title="Summary Analyzer">
      {({ business }) => <SummaryAnalyzerInner business={business} />}
    </AppShell>
  );
}
