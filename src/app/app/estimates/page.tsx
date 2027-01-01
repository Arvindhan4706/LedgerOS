"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileCheck2, Plus, ArrowRightCircle, Pencil, Trash2 } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { AlertBanner, EmptyState, Modal, StatusBadge } from "@/components/UiPrimitives";
import { LoadingPill } from "@/components/ui/spinner";
import { getCached, setCached } from "@/lib/client-cache";
import { formatMoney } from "@/lib/finance";
import { todayKey } from "@/lib/date";

interface EstimateRow {
  id: string;
  estimateNumber: string;
  clientName: string;
  issueDate: string;
  grandTotal: string;
  currency: string;
  status: string;
  convertedInvoiceId: string | null;
}

function EstimatesInner({ business }: { business: ActiveBusiness }) {
  const router = useRouter();
  const cacheKey = `estimates:${business.id}`;
  const [estimates, setEstimates] = useState<EstimateRow[]>(() => getCached<EstimateRow[]>(cacheKey) ?? []);
  const [loading, setLoading] = useState(() => getCached<EstimateRow[]>(cacheKey) === undefined);
  const [clients, setClients] = useState<Array<{ id: string; name: string; companyName: string | null }>>(
    () => getCached<Array<{ id: string; name: string; companyName: string | null }>>(`clients:${business.id}:`) ?? []
  );
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [clientId, setClientId] = useState("");
  const [title, setTitle] = useState("");
  const [currency, setCurrency] = useState(business.defaultCurrency || "");
  const [desc, setDesc] = useState("");
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState("0");
  const [taxRate, setTaxRate] = useState("0");
  const [error, setError] = useState("");

  const load = async () => {
    try {
      const [eRes, cRes] = await Promise.all([
        fetch(`/api/estimates?businessId=${business.id}`, { cache: "no-store" }),
        fetch(`/api/clients?businessId=${business.id}`, { cache: "no-store" }),
      ]);
      if (eRes.ok) {
        const list = (await eRes.json()).estimates || [];
        setEstimates(list);
        setCached(cacheKey, list);
      }
      if (cRes.ok) {
        const cList = (await cRes.json()).clients || [];
        setClients(cList);
        setCached(`clients:${business.id}:`, cList);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [business.id]);

  const openEdit = async (estId: string) => {
    setError("");
    const res = await fetch(`/api/estimates/${estId}?businessId=${business.id}`);
    if (!res.ok) {
      setError("Failed to load estimate details.");
      return;
    }
    const d = await res.json();
    const est = d.estimate;
    const firstItem = (d.items || [])[0];
    setEditingId(estId);
    setClientId(est.clientId || "");
    setTitle(est.title || "");
    setCurrency(est.currency || business.defaultCurrency || "");
    setDesc(firstItem?.description || "");
    setQty(String(firstItem?.quantity ?? "1"));
    setPrice(String(firstItem?.unitPrice ?? "0"));
    setTaxRate(String(firstItem?.taxRate ?? "0"));
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const url = editingId ? `/api/estimates/${editingId}` : "/api/estimates";
    const method = editingId ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessId: business.id,
        clientId,
        title: title.trim() || null,
        ...(!editingId ? { issueDate: todayKey() } : {}),
        currency: currency.toUpperCase(),
        items: [{ description: desc, quantity: qty, unitPrice: price, taxRate: taxRate || "0" }],
      }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      setError(errData.error || "Failed to save estimate.");
      return;
    }
    setOpen(false);
    setEditingId(null);
    setTitle("");
    setDesc("");
    setQty("1");
    setPrice("0");
    setTaxRate("0");
    load();
  };

  const handleConvert = async (id: string) => {
    const res = await fetch(`/api/estimates/${id}/convert`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ businessId: business.id }),
    });
    if (res.ok) {
      const d = await res.json();
      router.push(`/app/invoices/${d.invoice.id}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            setEditingId(null);
            setError("");
            setTitle("");
            setDesc("");
            setQty("1");
            setPrice("0");
            setTaxRate("0");
            setOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold btn-espresso rounded-full"
        >
          <Plus className="w-4 h-4" /> Create Estimate
        </button>
      </div>

      {error && <AlertBanner variant="error" message={error} />}

      {loading && estimates.length === 0 ? (
        <LoadingPill label="Loading estimates..." />
      ) : estimates.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 className="w-5 h-5" />}
          title="No estimates or quotations yet"
          description="Send formal quotes to clients and convert approved estimates into invoices in one click."
        />
      ) : (
        <div className="glass-card rounded-3xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/10 dark:border-white/15 bg-white/40 dark:bg-white/5 text-[11px] uppercase text-slate-500">
                <th className="py-3 px-5">Estimate #</th>
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/10">
              {estimates.map((est) => (
                <tr key={est.id}>
                  <td className="py-3 px-5 font-mono font-semibold">{est.estimateNumber}</td>
                  <td className="py-3 px-4">{est.clientName}</td>
                  <td className="py-3 px-4 text-right font-mono-num">
                    {formatMoney(est.grandTotal, est.currency)}
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge status={est.status} />
                  </td>
                  <td className="py-3 px-5 text-right">
                    {est.status !== "converted" && (
                      <button
                        type="button"
                        onClick={() => handleConvert(est.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#8b6b4a] dark:text-[#d6b38a] bg-indigo-50 rounded-lg mr-1.5"
                      >
                        <ArrowRightCircle className="w-3.5 h-3.5" /> Convert to Invoice
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(est.id)}
                      title="Edit estimate"
                      className="p-1 text-slate-600 hover:bg-slate-100 rounded inline-flex mr-1"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!confirm(`Delete estimate ${est.estimateNumber}?`)) return;
                        const delRes = await fetch(`/api/estimates/${est.id}?businessId=${business.id}`, { method: "DELETE" });
                        if (!delRes.ok) {
                          const d = await delRes.json().catch(() => ({}));
                          setError(d.error || "Failed to delete estimate.");
                          return;
                        }
                        load();
                      }}
                      title="Delete estimate"
                      className="p-1 text-rose-600 hover:bg-rose-50 rounded inline-flex"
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

      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          setEditingId(null);
        }}
        title={editingId ? "Edit Estimate" : "Create Estimate"}
      >
        <form onSubmit={handleSave} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Client *</label>
            <select
              required
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            >
              <option value="">Select client...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName || c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Currency *</label>
              <input
                type="text"
                required
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15 font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Line Item Description *</label>
            <input
              type="text"
              required
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">Quantity</label>
              <input
                type="number"
                step="0.01"
                required
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Unit Price</label>
              <input
                type="number"
                step="0.01"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Tax %</label>
              <input
                type="number"
                step="0.01"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
              />
            </div>
          </div>
          <button type="submit" className="w-full py-2 font-semibold btn-espresso rounded-full">
            {editingId ? "Update Estimate" : "Save Estimate"}
          </button>
        </form>
      </Modal>
    </div>
  );
}

export default function EstimatesPage() {
  return (
    <AppShell title="Estimates & Quotations">
      {({ business }) => <EstimatesInner business={business} />}
    </AppShell>
  );
}
