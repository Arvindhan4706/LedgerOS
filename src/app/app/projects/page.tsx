"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { FolderKanban, Plus, Archive, RotateCcw, Trash2 } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { EmptyState, Modal, StatusBadge } from "@/components/UiPrimitives";
import { LoadingPill } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast-provider";
import { getCached, setCached } from "@/lib/client-cache";
import { toDateKey } from "@/lib/date";

interface ProjectRow {
  id: string;
  name: string;
  clientName: string;
  status: string;
  progressPercent: number;
  deadline: string | null;
}

function ProjectsInner({ business }: { business: ActiveBusiness }) {
  const { toast } = useToast();
  const cacheKey = `projects:${business.id}`;
  const clientsCacheKey = `clients:${business.id}:`;
  const [projects, setProjects] = useState<ProjectRow[]>(() => getCached<ProjectRow[]>(cacheKey) ?? []);
  const [loading, setLoading] = useState(() => getCached<ProjectRow[]>(cacheKey) === undefined);
  const [clients, setClients] = useState<Array<{ id: string; name: string; companyName: string | null }>>(
    () => getCached<Array<{ id: string; name: string; companyName: string | null }>>(clientsCacheKey) ?? []
  );
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [clientId, setClientId] = useState("");
  const [description, setDescription] = useState("");
  const [deadline, setDeadline] = useState("");

  const load = async () => {
    try {
      const [pRes, cRes] = await Promise.all([
        fetch(`/api/projects?businessId=${business.id}`, { cache: "no-store" }),
        fetch(`/api/clients?businessId=${business.id}`, { cache: "no-store" }),
      ]);
      if (pRes.ok) {
        const list = (await pRes.json()).projects || [];
        setProjects(list);
        setCached(cacheKey, list);
      }
      if (cRes.ok) {
        const cList = (await cRes.json()).clients || [];
        setClients(cList);
        setCached(clientsCacheKey, cList);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [business.id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessId: business.id,
        clientId,
        name,
        description: description || undefined,
        deadline: deadline || null,
      }),
    });
    if (res.ok) {
      setOpen(false);
      setName("");
      setDescription("");
      setDeadline("");
      load();
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold btn-espresso rounded-full"
        >
          <Plus className="w-4 h-4" /> New Project
        </button>
      </div>

      {loading && projects.length === 0 ? (
        <LoadingPill label="Loading projects..." />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="w-5 h-5" />}
          title="No client projects yet"
          description="Create a project linked to any client to share progress updates, milestones, tasks, and files in their Client Portal."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((p) => (
            <Link
              key={p.id}
              href={`/app/projects/${p.id}`}
              className="glass-card rounded-3xl p-5 space-y-3 hover:border-[#8b6b4a]/40 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold truncate">{p.name}</h3>
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={p.status} />
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const nextStatus = p.status === "archived" ? "active" : "archived";
                      await fetch(`/api/projects/${p.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          businessId: business.id,
                          action: "update_project",
                          status: nextStatus,
                        }),
                      });
                      load();
                    }}
                    title={p.status === "archived" ? "Restore project" : "Archive project"}
                    className="p-1 text-slate-600 hover:bg-slate-100 rounded"
                  >
                    {p.status === "archived" ? (
                      <RotateCcw className="w-3.5 h-3.5" />
                    ) : (
                      <Archive className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (!confirm(`Delete project "${p.name}"?`)) return;
                      const res = await fetch(`/api/projects/${p.id}?businessId=${business.id}`, { method: "DELETE" });
                      if (res.ok) {
                        toast({ variant: "success", title: "Project deleted", description: `"${p.name}" was removed.` });
                      } else {
                        const err = await res.json().catch(() => ({}));
                        toast({ variant: "error", title: "Delete failed", description: err.error || "Could not delete project." });
                      }
                      load();
                    }}
                    title="Delete project"
                    className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="text-xs text-slate-500">{p.clientName}</div>
              <div>
                <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                  <span>Progress</span>
                  <span className="font-mono">{p.progressPercent}%</span>
                </div>
                <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#24211e] dark:bg-[#f2ece4] dark:text-[#1c1917] rounded-full"
                    style={{ width: `${p.progressPercent}%` }}
                  />
                </div>
              </div>
              {p.deadline && (
                <div className="text-[11px] text-slate-400">
                  Deadline: {toDateKey(p.deadline)}
                </div>
              )}
            </Link>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Create Client Project">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <select
            required
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
          >
            <option value="">Select client *</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.companyName || c.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Project Name *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
          />
          <textarea
            rows={3}
            placeholder="Project description & scope"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
          />
          <div>
            <label className="block font-semibold mb-1">Deadline (Optional)</label>
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
          </div>
          <button type="submit" className="w-full py-2 font-semibold btn-espresso rounded-full">
            Create Project
          </button>
        </form>
      </Modal>
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <AppShell title="Client Projects">
      {({ business }) => <ProjectsInner business={business} />}
    </AppShell>
  );
}
