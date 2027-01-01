"use client";

import React, { useEffect, useState } from "react";
import { TrendingUp, Plus, Download, Pencil, Trash2 } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { EmptyState, Modal } from "@/components/UiPrimitives";
import { LoadingPill } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast-provider";
import { getCached, setCached } from "@/lib/client-cache";
import { formatMoney } from "@/lib/finance";
import { toDateKey, todayKey } from "@/lib/date";

interface IncomeRow {
  id: string;
  source: string;
  category: string | null;
  description: string;
  amount: string;
  currency: string;
  receivedAt: string;
  paymentId: string | null;
}

function IncomeInner({ business }: { business: ActiveBusiness }) {
  const { toast } = useToast();
  const cacheKey = `income:${business.id}`;
  const [rows, setRows] = useState<IncomeRow[]>(() => getCached<IncomeRow[]>(cacheKey) ?? []);
  const [loading, setLoading] = useState(() => getCached<IncomeRow[]>(cacheKey) === undefined);
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(business.defaultCurrency || "");
  const [receivedAt, setReceivedAt] = useState(() => todayKey());

  const load = async () => {
    try {
      const res = await fetch(`/api/income?businessId=${business.id}`, { cache: "no-store" });
      if (res.ok) {
        const list = (await res.json()).income || [];
        setRows(list);
        setCached(cacheKey, list);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [business.id]);

  const [editingId, setEditingId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/income", {
      method: editingId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(editingId ? { id: editingId } : {}),
        businessId: business.id,
        source,
        category: category || undefined,
        description,
        amount,
        currency: currency.toUpperCase(),
        receivedAt,
      }),
    });
    if (res.ok) {
      toast({ variant: "success", title: editingId ? "Income updated" : "Income logged" });
      setOpen(false);
      setEditingId(null);
      setSource("");
      setDescription("");
      setAmount("");
      load();
    } else {
      const d = await res.json().catch(() => ({}));
      toast({ variant: "error", title: "Save failed", description: d.error || "Could not save income." });
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/income?id=${id}&businessId=${business.id}`, { method: "DELETE" });
    if (res.ok) toast({ variant: "success", title: "Income entry deleted" });
    else toast({ variant: "error", title: "Could not delete income entry" });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex justify-end gap-2">
        <a
          href={`/api/reports/export?businessId=${business.id}&dataset=income&format=csv`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-black/10 dark:border-white/15 glass-card rounded-lg"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </a>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold btn-espresso rounded-full"
        >
          <Plus className="w-4 h-4" /> Log Income
        </button>
      </div>

      {loading && rows.length === 0 ? (
        <LoadingPill label="Loading income..." />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<TrendingUp className="w-5 h-5" />}
          title="No income recorded yet"
          description="Invoice payments appear here automatically, and you can also log direct freelance earnings."
        />
      ) : (
        <div className="glass-card rounded-3xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/10 dark:border-white/15 bg-white/40 dark:bg-white/5 text-[11px] uppercase text-slate-500">
                <th className="py-3 px-5">Date</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/10">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-5 text-xs tabular-nums">
                    {toDateKey(r.receivedAt)}
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold">{r.source}</td>
                  <td className="py-3 px-4 text-xs">{r.category || "—"}</td>
                  <td className="py-3 px-4">{r.description}</td>
                  <td className="py-3 px-4 text-right font-mono-num font-semibold text-emerald-600">
                    +{formatMoney(r.amount, r.currency)}
                  </td>
                  <td className="py-3 px-5 text-right">
                    {!r.paymentId && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(r.id);
                            setSource(r.source || "");
                            setCategory(r.category || "");
                            setDescription(r.description || "");
                            setAmount(String(r.amount || ""));
                            setOpen(true);
                          }}
                          title="Edit income"
                          className="p-1 text-slate-600 hover:bg-slate-100 rounded mr-1"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(r.id)}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Log Freelance Income">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Source (e.g. Direct Client, Platform) *"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
            <input
              type="text"
              placeholder="Category (e.g. Consulting)"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
          </div>
          <input
            type="text"
            required
            placeholder="Description *"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              step="0.01"
              required
              placeholder="Amount *"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
            <input
              type="text"
              required
              placeholder="Currency *"
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15 font-mono"
            />
            <input
              type="date"
              required
              value={receivedAt}
              onChange={(e) => setReceivedAt(e.target.value)}
              className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
          </div>
          <button type="submit" className="w-full py-2 font-semibold btn-espresso rounded-full">
            Save Income
          </button>
        </form>
      </Modal>
    </div>
  );
}

export default function IncomePage() {
  return (
    <AppShell title="Freelance Income">
      {({ business }) => <IncomeInner business={business} />}
    </AppShell>
  );
}
