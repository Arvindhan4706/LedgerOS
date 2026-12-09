"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Link2, Plus, Trash2, ExternalLink, Download, CheckCircle2, Send } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/UiPrimitives";
import { BulkTaskImportModal } from "@/components/BulkTaskImportModal";

function OwnerProjectDetailInner({ projectId }: { projectId: string }) {
  const [data, setData] = useState<{
    project: Record<string, unknown>;
    client: Record<string, string> | null;
    milestones: Array<Record<string, string>>;
    tasks: Array<Record<string, string>>;
    updates: Array<Record<string, string>>;
    files: Array<Record<string, string>>;
    links: Array<Record<string, string>>;
  } | null>(null);

  const [projectName, setProjectName] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingTaskTitle, setEditingTaskTitle] = useState("");
  const [upTitle, setUpTitle] = useState("");
  const [upBody, setUpBody] = useState("");
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkClientVisible, setLinkClientVisible] = useState(false);
  const [linkError, setLinkError] = useState("");
  const [importOpen, setImportOpen] = useState(false);

  const load = async () => {
    const res = await fetch(`/api/projects/${projectId}`);
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    load();
  }, [projectId]);

  useEffect(() => {
    if (data?.project.name) setProjectName(String(data.project.name));
  }, [data?.project.name]);

  const postAction = async (payload: Record<string, unknown>) => {
    await fetch(`/api/projects/${projectId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    load();
  };

  const addLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError("");
    const title = linkTitle.trim();
    const url = linkUrl.trim();
    if (!title || !url) return;
    // Basic scheme guard — allow full URLs with or without a scheme.
    const normalized = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    try {
      new URL(normalized);
    } catch {
      setLinkError("Please enter a valid URL.");
      return;
    }
    const res = await fetch(`/api/projects/${projectId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add_link", title, url: normalized, clientVisible: linkClientVisible }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setLinkError(d.error || "Failed to add link.");
      return;
    }
    setLinkTitle("");
    setLinkUrl("");
    setLinkClientVisible(false);
    load();
  };

  const removeLink = async (linkId: string) => {
    if (!confirm("Remove this link?")) return;
    await fetch(`/api/projects/${projectId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "remove_link", linkId }),
    });
    load();
  };

  if (!data) return <div className="p-8 text-xs text-slate-400">Loading project...</div>;
  const p = data.project;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/app/projects" className="p-2 rounded-lg border border-black/10 dark:border-white/15">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold">{String(p.name)}</h2>
              <StatusBadge status={String(p.status)} />
            </div>
            <p className="text-xs text-slate-500">
              Client: {data.client?.companyName || data.client?.name}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <label className="font-semibold">Progress %:</label>
          <input
            type="number"
            min={0}
            max={100}
            defaultValue={Number(p.progressPercent)}
            onBlur={(e) =>
              postAction({ action: "update_project", progressPercent: Number(e.target.value) })
            }
            className="w-20 px-2.5 py-1.5 rounded border border-black/10 dark:border-white/15 font-mono"
          />
        </div>
      </div>

      {Boolean(p.completedConfirmedAt) && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl p-4 text-xs">
          <div className="font-bold text-emerald-700 dark:text-emerald-300">
            Client Confirmed Project Completion {p.clientRating ? `· Rating: ${p.clientRating}/5` : ""}
          </div>
          {Boolean(p.clientFeedback) && <div className="mt-1">{String(p.clientFeedback)}</div>}
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setImportOpen(true)}
          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/20"
        >
          Bulk Import Milestones &amp; Tasks
        </button>
      </div>

      <BulkTaskImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        businessId={String(data.project.businessId || "")}
        projectId={projectId}
        clientId={data.client?.id}
        onSuccess={load}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Milestones */}
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-bold">Project name</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              postAction({ action: "update_project", name: projectName });
            }}
            className="flex gap-2 text-xs"
          >
            <input
              required
              placeholder="Enter project name"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="flex-1 px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15"
            />
            <button type="submit" className="px-3 py-1.5 font-semibold btn-espresso rounded-full">
              Save
            </button>
          </form>
          <p className="text-xs text-slate-500">Use this name to identify the project.</p>
        </div>

        {/* Tasks */}
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-bold">Tasks</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              postAction({ action: "create_task", title: taskTitle, clientVisible: false });
              setTaskTitle("");
            }}
            className="flex gap-2 text-xs"
          >
            <input
              required
              placeholder="New task..."
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              className="flex-1 px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15"
            />
            <button type="submit" className="px-3 py-1.5 font-semibold btn-espresso rounded-full">
              Add
            </button>
          </form>
          <ul className="space-y-2 text-xs">
            {data.tasks.map((t) => (
              <li key={t.id} className="flex items-center gap-2.5 p-2.5 rounded-lg border border-black/5 dark:border-white/10">
                <button
                  type="button"
                  onClick={() =>
                    postAction({
                      action: "update_task_status",
                      taskId: t.id,
                      status: t.status === "done" ? "todo" : "done",
                    })
                  }
                  aria-label={t.status === "done" ? "Mark task as incomplete" : "Mark task as complete"}
                  className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                    t.status === "done"
                      ? "bg-[#24211e] border-[#24211e] text-white"
                      : "border-black/25 dark:border-white/30"
                  }`}
                >
                  {t.status === "done" && <CheckCircle2 className="w-3 h-3" />}
                </button>
                {editingTaskId === t.id ? (
                  <form className="flex-1 flex gap-2" onSubmit={(e) => { e.preventDefault(); postAction({ action: "update_task", taskId: t.id, title: editingTaskTitle }); setEditingTaskId(null); }}>
                    <input autoFocus value={editingTaskTitle} onChange={(e) => setEditingTaskTitle(e.target.value)} className="flex-1 px-2 py-1 rounded border border-black/10 text-xs" />
                    <button type="submit" className="text-xs font-semibold">Save</button>
                  </form>
                ) : <span className={`flex-1 ${t.status === "done" ? "line-through text-slate-400" : ""}`}>{t.title}</span>}
                {editingTaskId !== t.id && <button type="button" onClick={() => { setEditingTaskId(t.id ?? null); setEditingTaskTitle(t.title ?? ""); }} className="text-xs text-[#8b6b4a]">Edit</button>}
                <button type="button" onClick={() => { if (confirm("Delete this task?")) postAction({ action: "delete_task", taskId: t.id }); }} className="text-xs text-rose-600">Delete</button>
              </li>
            ))}
          </ul>
        </div>

        {/* Progress Updates */}
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-bold">Updates</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              postAction({ action: "post_update", title: upTitle, body: upBody });
              setUpTitle("");
              setUpBody("");
            }}
            className="space-y-2 text-xs"
          >
            <input
              required
              placeholder="Update title"
              value={upTitle}
              onChange={(e) => setUpTitle(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15"
            />
            <textarea
              required
              rows={2}
              placeholder="Share progress with your client..."
              value={upBody}
              onChange={(e) => setUpBody(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15"
            />
            <button type="submit" className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold btn-espresso rounded-full">
              <Send className="w-3.5 h-3.5" /> Share update
            </button>
          </form>
          <ul className="space-y-2.5 text-xs">
            {data.updates.map((u) => (
              <li key={u.id} className="p-3 rounded-lg bg-white/45 dark:bg-white/5">
                <div className="flex justify-between font-semibold">
                  <span>{u.title}</span>
                  <StatusBadge status={u.updateType || "progress"} />
                </div>
                <p className="text-slate-600 dark:text-slate-300 mt-1">{u.body}</p>
              </li>
            ))}
          </ul>
        </div>

        {/* Live Links */}
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Shared links</h3>
            <span className="text-[10px] uppercase tracking-wider font-bold text-[#8b6b4a] dark:text-[#d6b38a]">
              {data.links.length} shared
            </span>
          </div>
          <form onSubmit={addLink} className="space-y-2 text-xs">
            {linkError && (
              <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">
                {linkError}
              </div>
            )}
            <input
              required
              placeholder="Link title (e.g. Final Design — Figma)"
              value={linkTitle}
              onChange={(e) => setLinkTitle(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15"
            />
            <div className="flex gap-2">
              <input
                required
                type="text"
                placeholder="https://..."
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15 font-mono text-[11px]"
              />
              <button type="submit" className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold btn-espresso rounded-full">
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input type="checkbox" checked={linkClientVisible} onChange={(e) => setLinkClientVisible(e.target.checked)} />
              Share this link with the client
            </label>
          </form>
          {data.links.length === 0 ? (
            <p className="text-xs text-slate-400">
              No links yet. Add a Drive, Figma, Notion or other link for your client.
            </p>
          ) : (
            <ul className="space-y-2 text-xs">
              {data.links.map((l) => (
                <li
                  key={l.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-black/5 dark:border-white/10 bg-white/45 dark:bg-white/5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Link2 className="w-3.5 h-3.5 shrink-0 text-[#8b6b4a] dark:text-[#d6b38a]" />
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{l.title}</div>
                      <div className="text-slate-400 truncate font-mono text-[10px]">{l.url}</div>
                    </div>
                  </div>
                  <button type="button" onClick={() => postAction({ action: "set_link_visibility", linkId: l.id, clientVisible: !Boolean(l.clientVisible) })} className="text-xs text-[#8b6b4a] shrink-0">
                    {l.clientVisible ? "Hide" : "Share"}
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#8b6b4a] dark:text-[#d6b38a] font-semibold hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Open
                    </a>
                    <button
                      type="button"
                      onClick={() => l.id && removeLink(l.id)}
                      className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                      title="Remove link"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {data.files.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-black/8 dark:border-white/10">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Uploaded Files</div>
              <ul className="space-y-2 text-xs">
                {data.files.map((f) => (
                  <li key={f.id} className="flex items-center justify-between p-2.5 rounded-lg border border-black/5 dark:border-white/10">
                    <div>
                      <span className="font-semibold">{f.fileName}</span>
                      <span className="ml-2 text-slate-400 font-mono">v{f.version}</span>
                    </div>
                    <a
                      href={`/api/projects/${projectId}/files/${f.id}`}
                      className="inline-flex items-center gap-1 text-[#8b6b4a] dark:text-[#d6b38a] font-semibold"
                    >
                      <Download className="w-3.5 h-3.5" /> Download
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function OwnerProjectDetailPage() {
  const params = useParams<{ id: string }>();
  return (
    <AppShell title="Project Workspace">
      {() => <OwnerProjectDetailInner projectId={params.id} />}
    </AppShell>
  );
}
