"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Users, Plus, Search, Download, Archive, RotateCcw, Trash2 } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { EmptyState, Modal, StatusBadge } from "@/components/UiPrimitives";
import { LoadingPill } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast-provider";
import { getCached, setCached } from "@/lib/client-cache";

interface ClientRow {
  id: string;
  name: string;
  companyName: string | null;
  email: string | null;
  phone: string | null;
  currency: string | null;
  status: string;
}

function ClientsInner({ business }: { business: ActiveBusiness }) {
  const { toast } = useToast();
  const [q, setQ] = useState("");
  const cacheKey = `clients:${business.id}:${q}`;
  const [clients, setClients] = useState<ClientRow[]>(() => getCached<ClientRow[]>(`clients:${business.id}:`) ?? []);
  const [loading, setLoading] = useState(() => getCached<ClientRow[]>(`clients:${business.id}:`) === undefined);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [taxId, setTaxId] = useState("");
  const [currency, setCurrency] = useState(business.defaultCurrency || "");

  const load = async (query = q) => {
    const key = `clients:${business.id}:${query}`;
    try {
      const res = await fetch(`/api/clients?businessId=${business.id}&q=${encodeURIComponent(query)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const d = await res.json();
        const list = d.clients || [];
        setClients(list);
        setCached(key, list);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const cached = getCached<ClientRow[]>(cacheKey);
    if (cached) {
      setClients(cached);
      setLoading(false);
    }
    const timer = setTimeout(() => load(q), q ? 250 : 0);
    return () => clearTimeout(timer);
  }, [business.id, q]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessId: business.id,
        name,
        companyName: companyName || undefined,
        email: email || undefined,
        phone: phone || undefined,
        taxId: taxId || undefined,
        currency: currency || undefined,
      }),
    });
    if (res.ok) {
      setOpen(false);
      setName("");
      setCompanyName("");
      setEmail("");
      setPhone("");
      setTaxId("");
      load();
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search clients..."
            className="pl-9 pr-3 py-1.5 text-xs rounded-lg border border-black/10 dark:border-white/15 glass-card"
          />
        </div>
        <div className="flex items-center gap-2">
          <a
            href={`/api/reports/export?businessId=${business.id}&dataset=clients&format=csv`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-black/10 dark:border-white/15 glass-card rounded-lg"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </a>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold btn-espresso rounded-full"
          >
            <Plus className="w-4 h-4" /> Add Client
          </button>
        </div>
      </div>

      {loading && clients.length === 0 ? (
        <LoadingPill label="Loading clients..." />
      ) : clients.length === 0 ? (
        <EmptyState
          icon={<Users className="w-5 h-5" />}
          title="No clients yet"
          description="Add your first client to manage billing, estimates, projects, and payment history."
          action={
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="px-4 py-2 text-xs font-semibold btn-espresso rounded-full"
            >
              Add Client
            </button>
          }
        />
      ) : (
        <div className="glass-card rounded-3xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-black/10 dark:border-white/15 bg-white/40 dark:bg-white/5 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-5">Client</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">Currency</th>
                  <th className="py-3 px-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/10">
                {clients.map((c) => (
                  <tr key={c.id} className="hover:bg-white/45 dark:hover:bg-white/5 transition-colors">
                    <td className="py-3 px-5 font-semibold">
                      <Link
                        href={`/app/clients/${c.id}`}
                        className="text-[#8b6b4a] dark:text-[#d6b38a] hover:underline"
                      >
                        {c.companyName || c.name}
                      </Link>
                      {c.companyName && (
                        <div className="text-xs font-normal text-slate-500">{c.name}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">{c.email || "—"}</td>
                    <td className="py-3 px-4 text-xs text-slate-500">{c.phone || "—"}</td>
                    <td className="py-3 px-4 font-mono text-xs">{c.currency || "—"}</td>
                    <td className="py-3 px-5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <StatusBadge status={c.status} />
                        <button
                          type="button"
                          onClick={async () => {
                            const nextStatus = c.status === "archived" ? "active" : "archived";
                            await fetch(`/api/clients/${c.id}`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ businessId: business.id, status: nextStatus }),
                            });
                            load();
                          }}
                          title={c.status === "archived" ? "Restore client" : "Archive client"}
                          className="p-1 text-slate-600 hover:bg-slate-100 rounded"
                        >
                          {c.status === "archived" ? (
                            <RotateCcw className="w-3.5 h-3.5" />
                          ) : (
                            <Archive className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!confirm(`Delete client "${c.companyName || c.name}"?`)) return;
                            const res = await fetch(`/api/clients/${c.id}?businessId=${business.id}`, { method: "DELETE" });
                            const d = await res.json().catch(() => ({}));
                            if (!res.ok) {
                              toast({ variant: "error", title: "Delete failed", description: d.error || "Could not delete client." });
                              return;
                            }
                            if (d.archived) {
                              toast({
                                variant: "warning",
                                title: "Client archived instead of deleted",
                                description: `"${c.companyName || c.name}" has existing invoices, so it was archived to protect your financial history.`,
                              });
                            } else {
                              toast({ variant: "success", title: "Client deleted", description: `"${c.companyName || c.name}" was removed.` });
                            }
                            load();
                          }}
                          title="Delete client"
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add Client">
        <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold mb-1">Contact Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Company Name</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Tax ID (GSTIN/EIN/VAT)</label>
              <input
                type="text"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Currency</label>
              <input
                type="text"
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15 font-mono"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-2 font-semibold btn-espresso rounded-full"
          >
            Save Client
          </button>
        </form>
      </Modal>
    </div>
  );
}

export default function ClientsPage() {
  return (
    <AppShell title="Clients">
      {({ business }) => <ClientsInner business={business} />}
    </AppShell>
  );
}
