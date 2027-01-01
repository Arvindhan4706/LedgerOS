"use client";

import React, { useEffect, useState } from "react";
import { Wallet, Plus, Download, Pencil, Trash2 } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { EmptyState, Modal } from "@/components/UiPrimitives";
import { LoadingPill } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast-provider";
import { getCached, setCached } from "@/lib/client-cache";
import { formatMoney } from "@/lib/finance";
import { toDateKey, todayKey } from "@/lib/date";

interface ExpenseRow {
  id: string;
  vendor: string | null;
  categoryName: string | null;
  description: string;
  amount: string;
  currency: string;
  expenseDate: string;
  isTaxDeductible: boolean;
}

function ExpensesInner({ business }: { business: ActiveBusiness }) {
  const { toast } = useToast();
  const cacheKey = `expenses:${business.id}`;
  const [expenses, setExpenses] = useState<ExpenseRow[]>(() => getCached<ExpenseRow[]>(cacheKey) ?? []);
  const [loading, setLoading] = useState(() => getCached<ExpenseRow[]>(cacheKey) === undefined);
  const [open, setOpen] = useState(false);
  const [vendor, setVendor] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(business.defaultCurrency || "");
  const [expenseDate, setExpenseDate] = useState(() => todayKey());
  const [isTaxDeductible, setIsTaxDeductible] = useState(false);

  const load = async () => {
    try {
      const res = await fetch(`/api/expenses?businessId=${business.id}`, { cache: "no-store" });
      if (res.ok) {
        const list = (await res.json()).expenses || [];
        setExpenses(list);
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
    const res = await fetch("/api/expenses", {
      method: editingId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(editingId ? { id: editingId } : {}),
        businessId: business.id,
        vendor: vendor || undefined,
        categoryName: categoryName || undefined,
        description,
        amount,
        currency: currency.toUpperCase(),
        expenseDate,
        isTaxDeductible,
      }),
    });
    if (res.ok) {
      toast({ variant: "success", title: editingId ? "Expense updated" : "Expense recorded" });
      setOpen(false);
      setEditingId(null);
      setVendor("");
      setCategoryName("");
      setDescription("");
      setAmount("");
      load();
    } else {
      const d = await res.json().catch(() => ({}));
      toast({ variant: "error", title: "Save failed", description: d.error || "Could not save expense." });
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/expenses?id=${id}&businessId=${business.id}`, { method: "DELETE" });
    if (res.ok) toast({ variant: "success", title: "Expense deleted" });
    else toast({ variant: "error", title: "Could not delete expense" });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex justify-end gap-2">
        <a
          href={`/api/reports/export?businessId=${business.id}&dataset=expenses&format=csv`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-black/10 dark:border-white/15 glass-card rounded-lg"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </a>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold btn-espresso rounded-full"
        >
          <Plus className="w-4 h-4" /> Log Expense
        </button>
      </div>

      {loading && expenses.length === 0 ? (
        <LoadingPill label="Loading expenses..." />
      ) : expenses.length === 0 ? (
        <EmptyState
          icon={<Wallet className="w-5 h-5" />}
          title="No expenses recorded"
          description="Track business expenses, custom categories, vendors, and tax-deductible items."
        />
      ) : (
        <div className="glass-card rounded-3xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/10 dark:border-white/15 bg-white/40 dark:bg-white/5 text-[11px] uppercase text-slate-500">
                <th className="py-3 px-5">Date</th>
                <th className="py-3 px-4">Vendor</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4">Deductible</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/10">
              {expenses.map((ex) => (
                <tr key={ex.id}>
                  <td className="py-3 px-5 text-xs tabular-nums">
                    {toDateKey(ex.expenseDate)}
                  </td>
                  <td className="py-3 px-4 text-xs">{ex.vendor || "—"}</td>
                  <td className="py-3 px-4 text-xs">{ex.categoryName || "Uncategorized"}</td>
                  <td className="py-3 px-4">{ex.description}</td>
                  <td className="py-3 px-4 text-xs">{ex.isTaxDeductible ? "Yes" : "No"}</td>
                  <td className="py-3 px-4 text-right font-mono-num font-semibold text-rose-600">
                    {formatMoney(ex.amount, ex.currency)}
                  </td>
                  <td className="py-3 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(ex.id);
                        setVendor(ex.vendor || "");
                        setCategoryName(ex.categoryName || "");
                        setDescription(ex.description || "");
                        setAmount(String(ex.amount || ""));
                        setOpen(true);
                      }}
                      title="Edit expense"
                      className="p-1 text-slate-600 hover:bg-slate-100 rounded mr-1"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(ex.id)}
                      className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Log Expense">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Vendor / Merchant"
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
            <input
              type="text"
              placeholder="Custom Category (e.g. Software)"
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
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
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
          </div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={isTaxDeductible}
              onChange={(e) => setIsTaxDeductible(e.target.checked)}
            />
            Tax-deductible business expense
          </label>
          <button type="submit" className="w-full py-2 font-semibold btn-espresso rounded-full">
            Save Expense
          </button>
        </form>
      </Modal>
    </div>
  );
}

export default function ExpensesPage() {
  return (
    <AppShell title="Expenses">
      {({ business }) => <ExpensesInner business={business} />}
    </AppShell>
  );
}
