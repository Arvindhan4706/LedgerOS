"use client";

import React, { useEffect, useState } from "react";
import { Repeat, Plus, Play, Trash2 } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { AlertBanner, EmptyState, Modal, StatusBadge } from "@/components/UiPrimitives";
import { LoadingPill } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast-provider";
import { getCached, setCached } from "@/lib/client-cache";
import { toDateKey, todayKey } from "@/lib/date";

interface ScheduleRow {
  id: string;
  title: string;
  clientName: string;
  frequency: string;
  nextRunAt: string;
  currency: string;
  status: string;
}

function RecurringInner({ business }: { business: ActiveBusiness }) {
  const { toast } = useToast();
  const cacheKey = `recurring:${business.id}`;
  const [schedules, setSchedules] = useState<ScheduleRow[]>(() => getCached<ScheduleRow[]>(cacheKey) ?? []);
  const [loading, setLoading] = useState(() => getCached<ScheduleRow[]>(cacheKey) === undefined);
  const [clients, setClients] = useState<Array<{ id: string; name: string; companyName: string | null }>>([]);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [clientId, setClientId] = useState("");
  const [frequency, setFrequency] = useState<"weekly" | "monthly" | "quarterly" | "yearly">("monthly");
  const [startDate, setStartDate] = useState(() => todayKey());
  const [currency, setCurrency] = useState(business.defaultCurrency || "");
  const [desc, setDesc] = useState("");
  const [price, setPrice] = useState("0");
  const [runMsg, setRunMsg] = useState("");

  const load = async () => {
    try {
      const [rRes, cRes] = await Promise.all([
        fetch(`/api/recurring?businessId=${business.id}`, { cache: "no-store" }),
        fetch(`/api/clients?businessId=${business.id}`, { cache: "no-store" }),
      ]);
      if (rRes.ok) {
        const list = (await rRes.json()).schedules || [];
        setSchedules(list);
        setCached(cacheKey, list);
      }
      if (cRes.ok) setClients((await cRes.json()).clients || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [business.id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/recurring", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessId: business.id,
        clientId,
        title,
        frequency,
        startDate,
        currency: currency.toUpperCase(),
        items: [{ description: desc, quantity: 1, unitPrice: price, taxRate: 0 }],
      }),
    });
    if (res.ok) {
      toast({ variant: "success", title: "Recurring schedule created" });
      setOpen(false);
      setTitle("");
      setDesc("");
      load();
    } else {
      const d = await res.json().catch(() => ({}));
      toast({ variant: "error", title: "Save failed", description: d.error || "Could not create schedule." });
    }
  };

  const runDueNow = async () => {
    const res = await fetch("/api/recurring/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ businessId: business.id }),
    });
    const d = await res.json();
    setRunMsg(`Processed ${d.processed ?? 0} due recurring schedule(s).`);
    load();
  };

  const toggleStatus = async (id: string, status: "active" | "paused") => {
    await fetch("/api/recurring", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ businessId: business.id, id, status }),
    });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={runDueNow}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-black/10 dark:border-white/15 glass-card rounded-lg"
        >
          <Play className="w-3.5 h-3.5" /> Run Due Schedules
        </button>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold btn-espresso rounded-full"
        >
          <Plus className="w-4 h-4" /> New Schedule
        </button>
      </div>

      {runMsg && <AlertBanner variant="info" message={runMsg} />}

      {loading && schedules.length === 0 ? (
        <LoadingPill label="Loading recurring schedules..." />
      ) : schedules.length === 0 ? (
        <EmptyState
          icon={<Repeat className="w-5 h-5" />}
          title="No recurring billing schedules"
          description="Automate weekly, monthly, quarterly, or annual retainers with idempotent invoice generation."
        />
      ) : (
        <div className="glass-card rounded-3xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/10 dark:border-white/15 bg-white/40 dark:bg-white/5 text-[11px] uppercase text-slate-500">
                <th className="py-3 px-5">Title</th>
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4">Frequency</th>
                <th className="py-3 px-4">Next Run</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/10">
              {schedules.map((s) => (
                <tr key={s.id}>
                  <td className="py-3 px-5 font-semibold">{s.title}</td>
                  <td className="py-3 px-4">{s.clientName}</td>
                  <td className="py-3 px-4 capitalize text-xs">{s.frequency}</td>
                  <td className="py-3 px-4 text-xs tabular-nums">
                    {toDateKey(s.nextRunAt)}
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge status={s.status} />
                  </td>
                  <td className="py-3 px-5 text-right">
                    {s.status === "active" ? (
                      <button
                        type="button"
                        onClick={() => toggleStatus(s.id, "paused")}
                        className="text-xs text-amber-600 font-semibold"
                      >
                        Pause
                      </button>
                    ) : s.status === "paused" ? (
                      <button
                        type="button"
                        onClick={() => toggleStatus(s.id, "active")}
                        className="text-xs text-emerald-600 font-semibold"
                      >
                        Resume
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={async () => {
                        if (!confirm("Delete this recurring schedule?")) return;
                        await fetch(`/api/recurring?id=${s.id}&businessId=${business.id}`, { method: "DELETE" });
                        load();
                      }}
                      title="Delete schedule"
                      className="p-1 ml-2 text-rose-600 hover:bg-rose-50 rounded inline-flex"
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

      <Modal open={open} onClose={() => setOpen(false)} title="Create Recurring Schedule">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <input
            type="text"
            required
            placeholder="Schedule title (e.g. Monthly Retainer)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
          />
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
          <div className="grid grid-cols-3 gap-2">
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as typeof frequency)}
              className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            >
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
            </select>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
            <input
              type="text"
              required
              placeholder="Currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15 font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              placeholder="Line item description"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
            <input
              type="number"
              required
              placeholder="Amount"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
          </div>
          <button type="submit" className="w-full py-2 font-semibold btn-espresso rounded-full">
            Create Schedule
          </button>
        </form>
      </Modal>
    </div>
  );
}

export default function RecurringPage() {
  return (
    <AppShell title="Recurring Billing">
      {({ business }) => <RecurringInner business={business} />}
    </AppShell>
  );
}
