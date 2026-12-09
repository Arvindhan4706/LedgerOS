"use client";

import React, { useEffect, useState } from "react";
import { Package, Plus, Pencil, Trash2 } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { EmptyState, Modal } from "@/components/UiPrimitives";
import { formatMoney } from "@/lib/finance";

interface ProductRow {
  id: string;
  name: string;
  description: string | null;
  unit: string | null;
  unitPrice: string;
  taxRate: string;
  currency: string | null;
}

function ProductsInner({ business }: { business: ActiveBusiness }) {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [unit, setUnit] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [taxRate, setTaxRate] = useState(business.defaultTaxRate || "0");

  const load = async () => {
    const res = await fetch(`/api/products?businessId=${business.id}`);
    if (res.ok) setProducts((await res.json()).products || []);
  };

  useEffect(() => {
    load();
  }, [business.id]);

  const [editingId, setEditingId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/products", {
      method: editingId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(editingId ? { id: editingId } : {}),
        businessId: business.id,
        name,
        description: description || undefined,
        unit: unit || undefined,
        unitPrice,
        taxRate,
      }),
    });
    if (res.ok) {
      setOpen(false);
      setEditingId(null);
      setName("");
      setDescription("");
      setUnitPrice("");
      load();
    }
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/products?id=${id}&businessId=${business.id}`, { method: "DELETE" });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold btn-espresso rounded-full"
        >
          <Plus className="w-4 h-4" /> Add Product / Service
        </button>
      </div>

      {products.length === 0 ? (
        <EmptyState
          icon={<Package className="w-5 h-5" />}
          title="No saved products or services"
          description="Save frequently billed services with your own descriptions and rates to insert them into invoices in one click."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {products.map((p) => (
            <div
              key={p.id}
              className="glass-card rounded-3xl p-5 flex justify-between items-start gap-3"
            >
              <div>
                <h3 className="text-sm font-bold">{p.name}</h3>
                {p.description && <p className="text-xs text-slate-500 mt-1">{p.description}</p>}
                <div className="mt-3 text-xs font-mono-num font-semibold text-[#8b6b4a] dark:text-[#d6b38a]">
                  {formatMoney(p.unitPrice, p.currency || business.defaultCurrency)}
                  {p.unit ? ` / ${p.unit}` : ""} · Tax {Number(p.taxRate)}%
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(p.id);
                    setName(p.name || "");
                    setDescription(p.description || "");
                    setUnit(p.unit || "");
                    setUnitPrice(String(p.unitPrice || ""));
                    setTaxRate(String(p.taxRate || ""));
                    setOpen(true);
                  }}
                  title="Edit product"
                  className="p-1 text-slate-600 hover:bg-slate-100 rounded"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(p.id)}
                  className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Save Product or Service">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <input
            type="text"
            required
            placeholder="Service / Product Name *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
          />
          <textarea
            placeholder="Default Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="Unit (e.g. hr, project)"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
            <input
              type="number"
              step="0.01"
              required
              placeholder="Price *"
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
              className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
            <input
              type="number"
              step="0.01"
              placeholder="Tax %"
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
              className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
          </div>
          <button type="submit" className="w-full py-2 font-semibold btn-espresso rounded-full">
            Save Service
          </button>
        </form>
      </Modal>
    </div>
  );
}

export default function ProductsPage() {
  return (
    <AppShell title="Products & Services">
      {({ business }) => <ProductsInner business={business} />}
    </AppShell>
  );
}
