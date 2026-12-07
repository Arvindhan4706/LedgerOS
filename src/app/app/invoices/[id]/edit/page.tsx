"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Plus, Trash2, Package, Bookmark } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { AlertBanner, Modal } from "@/components/UiPrimitives";
import { computeInvoiceTotals, formatMoney, type DiscountType } from "@/lib/finance";

interface ClientOpt {
  id: string;
  name: string;
  companyName: string | null;
  email: string | null;
  currency: string | null;
}

interface ProductOpt {
  id: string;
  name: string;
  description: string | null;
  unit: string | null;
  unitPrice: string;
  taxRate: string;
}

interface SavedNoteOpt {
  id: string;
  title: string;
  category: string;
  content: string;
}

interface InvoiceItem {
  id: string;
  description: string;
  unit: string | null;
  quantity: string;
  unitPrice: string;
  taxRate: string;
  lineSubtotal: string;
  lineTax: string;
  lineTotal: string;
  sortOrder: number;
}

function EditInvoiceInner({ business }: { business: ActiveBusiness }) {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const invoiceId = params.id!;

  const [clients, setClients] = useState<ClientOpt[]>([]);
  const [templates, setTemplates] = useState<Array<{ id: string; name: string; primaryColor: string }>>([]);
  const [products, setProducts] = useState<ProductOpt[]>([]);
  const [savedNotes, setSavedNotes] = useState<SavedNoteOpt[]>([]);
  const [productModalOpen, setProductModalOpen] = useState(false);

  const [clientId, setClientId] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [title, setTitle] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [currency, setCurrency] = useState(business.defaultCurrency || "");
  const [discountType, setDiscountType] = useState<DiscountType | "">("");
  const [discountValue, setDiscountValue] = useState("0");
  const [paymentInstructions, setPaymentInstructions] = useState(
    business.defaultPaymentInstructions || ""
  );
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState("");

  const [items, setItems] = useState<
    Array<{
      id: string | null;
      description: string;
      unit: string;
      quantity: string;
      unitPrice: string;
      taxRate: string;
    }>
  >([
    {
      id: null,
      description: "",
      unit: "",
      quantity: "1",
      unitPrice: "0",
      taxRate: business.defaultTaxRate || "0",
    },
  ]);

  const [invoiceStatus, setInvoiceStatus] = useState("draft");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch(`/api/clients?businessId=${business.id}`).then((r) => r.json()),
      fetch(`/api/templates?businessId=${business.id}`).then((r) => r.json()),
      fetch(`/api/products?businessId=${business.id}`).then((r) => r.json()),
      fetch(`/api/saved-notes?businessId=${business.id}`).then((r) => r.json()),
      fetch(`/api/invoices/${invoiceId}?businessId=${business.id}`).then((r) => r.json()),
    ]).then(async ([cData, tData, pData, nData, invData]) => {
      setClients(cData.clients || []);
      setTemplates(tData.templates || []);
      setProducts(pData.products || []);
      setSavedNotes(nData.notes || []);

      if (!invData.ok) {
        setError("Failed to load invoice");
        setLoading(false);
        return;
      }

      const d = await invData.json();
      const inv = d.invoice;

      // Only draft invoices can be edited
      if (inv.status !== "draft") {
        setError("Only draft invoices can be edited.");
        setLoading(false);
        return;
      }

      setInvoiceStatus(inv.status || "draft");
      setClientId(inv.clientId || "");
      setTemplateId(inv.templateId || "");
      setInvoiceNumber(inv.invoiceNumber || "");
      setTitle(inv.title || "");
      setIssueDate(String(inv.issueDate).slice(0, 10));
      setDueDate(String(inv.dueDate).slice(0, 10));
      setCurrency(inv.currency || business.defaultCurrency || "");
      setDiscountType((inv.discountType as DiscountType | null) || "");
      setDiscountValue(String(inv.discountValue || "0"));
      setPaymentInstructions(inv.paymentInstructions || "");
      setNotes(inv.notes || "");
      setTerms(inv.terms || "");

      const mappedItems = (d.items || []).map((it: InvoiceItem) => ({
        id: it.id ?? null,
        description: it.description || "",
        unit: it.unit || "",
        quantity: String(it.quantity || "1"),
        unitPrice: String(it.unitPrice || "0"),
        taxRate: String(it.taxRate || "0"),
      }));
      setItems(mappedItems.length > 0 ? mappedItems : items);
      setLoading(false);
    });
  }, [business.id, invoiceId]);

  const selectedClient = clients.find((c) => c.id === clientId);

  const computed = useMemo(() => {
    try {
      return computeInvoiceTotals({
        items: items.map((i) => ({
          description: i.description || "Item",
          quantity: i.quantity || "0",
          unitPrice: i.unitPrice || "0",
          taxRate: i.taxRate || "0",
        })),
        invoiceDiscountType: discountType || null,
        invoiceDiscountValue: discountValue || "0",
      });
    } catch {
      return null;
    }
  }, [items, discountType, discountValue]);

  const addProductAsItem = (p: ProductOpt) => {
    setItems((prev) => [
      ...prev.filter((x) => x.description.trim() !== "" || Number(x.unitPrice) > 0),
      {
        id: null,
        description: p.description ? `${p.name} — ${p.description}` : p.name,
        unit: p.unit || "",
        quantity: "1",
        unitPrice: p.unitPrice,
        taxRate: p.taxRate || business.defaultTaxRate || "0",
      },
    ]);
    setProductModalOpen(false);
  };

  const handleUpdate = async () => {
    setError("");
    if (!clientId) {
      setError("Please select a client.");
      return;
    }
    if (!currency.trim()) {
      setError("Please specify a currency code.");
      return;
    }
    if (items.some((i) => !i.description.trim())) {
      setError("Every line item must have a description.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/invoices/${invoiceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: business.id,
          action: "update",
          clientId,
          templateId: templateId || null,
          invoiceNumber: invoiceNumber.trim() || undefined,
          title: title.trim() || undefined,
          issueDate,
          dueDate,
          currency: currency.trim().toUpperCase(),
          discountType: discountType || null,
          discountValue: discountValue || "0",
          paymentInstructions: paymentInstructions || undefined,
          notes: notes || undefined,
          terms: terms || undefined,
          items: items.map((i) => ({
            description: i.description,
            unit: i.unit || undefined,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            taxRate: i.taxRate,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update invoice");
        return;
      }
      router.push(`/app/invoices/${invoiceId}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="glass-pill px-5 py-2.5 rounded-full text-xs font-medium text-[#5c554e] animate-pulse">
          Loading invoice...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <AppShell title="Edit Invoice">
        {({ business }) => (
          <div className="space-y-5">
            <Link
              href="/app/invoices"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Invoices
            </Link>
            <AlertBanner variant="error" message={error} />
          </div>
        )}
      </AppShell>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 glass-card rounded-3xl px-4 py-3 shadow-sm">
        <Link
          href={`/app/invoices/${invoiceId}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Invoice
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={handleUpdate}
            className="px-4 py-2 text-xs font-semibold border border-black/10 dark:border-white/15 rounded-lg hover:bg-slate-50"
          >
            Update Invoice
          </button>
        </div>
      </div>

      {error && <AlertBanner variant="error" message={error} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-5">
          <div className="glass-card rounded-3xl p-5 space-y-4">
            <h2 className="text-sm font-bold">Invoice Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Client *</label>
                <select
                  value={clientId}
                  onChange={(e) => {
                    setClientId(e.target.value);
                    const c = clients.find((x) => x.id === e.target.value);
                    if (c?.currency) setCurrency(c.currency);
                  }}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 backdrop-blur-sm"
                >
                  <option value="">Select client...</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.companyName || c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Currency *</label>
                <input
                  type="text"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 backdrop-blur-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Invoice #</label>
                <input
                  type="text"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 backdrop-blur-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">PDF Template</label>
                <select
                  value={templateId}
                  onChange={(e) => setTemplateId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 backdrop-blur-sm"
                >
                  <option value="">Default Branding</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Issue Date</label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 backdrop-blur-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Due Date</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 backdrop-blur-sm"
                />
              </div>
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Invoice Title (Optional)"
              className="w-full px-3 py-2 text-xs rounded-lg border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 backdrop-blur-sm"
            />
          </div>

          <div className="glass-card rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Line Items</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-black/10 dark:border-white/15 rounded-lg"
                >
                  <Package className="w-3.5 h-3.5" /> Add Saved Service
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setItems([
                      ...items,
                      {
                        id: null,
                        description: "",
                        unit: "",
                        quantity: "1",
                        unitPrice: "0",
                        taxRate: business.defaultTaxRate || "0",
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#8b6b4a] dark:text-[#d6b38a] bg-indigo-50 dark:bg-indigo-950/50 rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Item
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {items.map((item, idx) => (
                <div
                  key={item.id ?? idx}
                  className="grid grid-cols-12 gap-2 items-end p-3 rounded-lg bg-white/45 dark:bg-white/5"
                >
                  <div className="col-span-12 sm:col-span-5">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Description *
                    </label>
                    <input
                      type="text"
                      value={item.description}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx]!.description = e.target.value;
                        setItems(next);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs rounded border border-black/10 dark:border-white/15 glass-card"
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Qty</label>
                    <input
                      type="number"
                      step="0.01"
                      value={item.quantity}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx]!.quantity = e.target.value;
                        setItems(next);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs rounded border border-black/10 dark:border-white/15 glass-card font-mono"
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Price</label>
                    <input
                      type="number"
                      step="0.01"
                      value={item.unitPrice}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx]!.unitPrice = e.target.value;
                        setItems(next);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs rounded border border-black/10 dark:border-white/15 glass-card font-mono"
                    />
                  </div>
                  <div className="col-span-3 sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Tax %</label>
                    <input
                      type="number"
                      step="0.01"
                      value={item.taxRate}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx]!.taxRate = e.target.value;
                        setItems(next);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs rounded border border-black/10 dark:border-white/15 glass-card font-mono"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setItems(items.filter((_, i) => i !== idx))}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-black/10 dark:border-white/15">
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as DiscountType | "")}
                className="px-2.5 py-1.5 text-xs rounded border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 backdrop-blur-sm"
              >
                <option value="">No Discount</option>
                <option value="percentage">Percentage Discount (%)</option>
                <option value="fixed">Fixed Discount</option>
              </select>
              <input
                type="number"
                step="0.01"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                placeholder="Discount value"
                className="px-2.5 py-1.5 text-xs rounded border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 backdrop-blur-sm font-mono"
              />
            </div>
          </div>

          <div className="glass-card rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Notes & Payment Instructions</h2>
              {savedNotes.length > 0 && (
                <select
                  onChange={(e) => {
                    const n = savedNotes.find((x) => x.id === e.target.value);
                    if (!n) return;
                    if (n.category === "payment_instructions") setPaymentInstructions(n.content);
                    else if (n.category === "terms") setTerms(n.content);
                    else setNotes(n.content);
                  }}
                  defaultValue=""
                  className="px-2.5 py-1 text-xs rounded border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 backdrop-blur-sm"
                >
                  <option value="" disabled>
                    Insert Saved Note...
                  </option>
                  {savedNotes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <textarea
              rows={2}
              value={paymentInstructions}
              onChange={(e) => setPaymentInstructions(e.target.value)}
              placeholder="Payment instructions (UPI, Bank Transfer, Payment Link)..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 backdrop-blur-sm"
            />
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes to client..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 backdrop-blur-sm"
            />
            <textarea
              rows={2}
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              placeholder="Terms & conditions..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 backdrop-blur-sm"
            />
          </div>
        </div>

        {/* Live A4 Preview */}
        <div className="lg:col-span-5">
          <div className="sticky top-20 bg-white text-slate-900 border border-slate-200 rounded-xl shadow-md p-7 space-y-6">
            <div className="flex justify-between items-start border-b border-slate-200 pb-4">
              <div>
                <div className="text-base font-bold">{business.name}</div>
                {business.email && <div className="text-xs text-slate-500">{business.email}</div>}
              </div>
              <div className="text-right">
                <div className="text-lg font-extrabold text-[#8b6b4a] dark:text-[#d6b38a]">INVOICE</div>
                <div className="text-xs font-mono text-slate-600">
                  {invoiceNumber || "AUTO-NUMBER"}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Issue: {issueDate} · Due: {dueDate}
                </div>
              </div>
            </div>

            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Bill To</div>
              <div className="text-sm font-semibold mt-0.5">
                {selectedClient ? selectedClient.companyName || selectedClient.name : "Select a client"}
              </div>
            </div>

            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 text-left">Item</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Rate</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((it, idx) => (
                  <tr key={it.id ?? idx}>
                    <td className="py-2">{it.description || "—"}</td>
                    <td className="py-2 text-right font-mono-num">{it.quantity}</td>
                    <td className="py-2 text-right font-mono-num">
                      {formatMoney(it.unitPrice || 0, currency)}
                    </td>
                    <td className="py-2 text-right font-mono-num font-semibold">
                      {formatMoney(computed?.items[idx]?.lineTotal || 0, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {computed && (
              <div className="border-t border-slate-200 pt-3 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal</span>
                  <span className="font-mono-num">{formatMoney(computed.subtotal, currency)}</span>
                </div>
                {Number(computed.discountTotal) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span className="font-mono-num">-{formatMoney(computed.discountTotal, currency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-500">
                  <span>Tax</span>
                  <span className="font-mono-num">{formatMoney(computed.taxTotal, currency)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-[#8b6b4a] dark:text-[#d6b38a] pt-2 border-t border-slate-200">
                  <span>Grand Total</span>
                  <span className="font-mono-num">{formatMoney(computed.grandTotal, currency)}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title="Insert Saved Product or Service"
      >
        {products.length === 0 ? (
          <div className="text-xs text-slate-500 py-4 text-center">
            No saved services yet.{" "}
            <Link href="/app/products" className="text-[#8b6b4a] dark:text-[#d6b38a] underline">
              Add Products & Services
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-black/5 dark:divide-white/10">
            {products.map((p) => (
              <li key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold">{p.name}</div>
                  <div className="text-slate-500 font-mono-num">
                    {formatMoney(p.unitPrice, currency)} · Tax {Number(p.taxRate)}%
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => addProductAsItem(p)}
                  className="px-3 py-1.5 text-xs font-semibold btn-espresso rounded-full"
                >
                  Insert
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
}

export default function EditInvoicePage() {
  return (
    <AppShell title="Edit Invoice">
      {({ business }) => <EditInvoiceInner business={business} />}
    </AppShell>
  );
}
