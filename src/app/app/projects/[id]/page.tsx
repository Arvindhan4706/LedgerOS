"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Upload, Download, CheckCircle2, Send } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/UiPrimitives";

function OwnerProjectDetailInner({ projectId }: { projectId: string }) {
  const [data, setData] = useState<{
    project: Record<string, unknown>;
    client: Record<string, string> | null;
    milestones: Array<Record<string, string>>;
    tasks: Array<Record<string, string>>;
    updates: Array<Record<string, string>>;
    files: Array<Record<string, string>>;
  } | null>(null);

  const [msTitle, setMsTitle] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [upTitle, setUpTitle] = useState("");
  const [upBody, setUpBody] = useState("");

  const load = async () => {
    const res = await fetch(`/api/projects/${projectId}`);
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    load();
  }, [projectId]);

  const postAction = async (payload: Record<string, unknown>) => {
    await fetch(`/api/projects/${projectId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    load();
  };

  const uploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("clientVisible", "true");
    await fetch(`/api/projects/${projectId}/files`, { method: "POST", body: fd });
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Milestones */}
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-bold">Milestones &amp; Client Approvals</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              postAction({ action: "create_milestone", title: msTitle });
              setMsTitle("");
            }}
            className="flex gap-2 text-xs"
          >
            <input
              required
              placeholder="New milestone title..."
              value={msTitle}
              onChange={(e) => setMsTitle(e.target.value)}
              className="flex-1 px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15"
            />
            <button type="submit" className="px-3 py-1.5 font-semibold btn-espresso rounded-full">
              Add
            </button>
          </form>
          <ul className="space-y-2.5 text-xs">
            {data.milestones.map((m) => (
              <li key={m.id} className="p-3 rounded-lg bg-white/45 dark:bg-white/5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{m.title}</div>
                  {m.approvalNote && <div className="text-slate-500 mt-0.5">Client note: {m.approvalNote}</div>}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={m.status || "pending"} />
                  {m.status === "pending" && (
                    <button
                      type="button"
                      onClick={() =>
                        postAction({ action: "request_milestone_approval", milestoneId: m.id })
                      }
                      className="text-[#8b6b4a] dark:text-[#d6b38a] font-semibold hover:underline"
                    >
                      Request Approval
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Tasks */}
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-bold">Tasks</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              postAction({ action: "create_task", title: taskTitle, clientVisible: true });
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
              <li key={t.id} className="flex items-center justify-between p-2.5 rounded-lg border border-black/5 dark:border-white/10">
                <span>{t.title}</span>
                <button
                  type="button"
                  onClick={() =>
                    postAction({
                      action: "update_task_status",
                      taskId: t.id,
                      status: t.status === "done" ? "todo" : "done",
                    })
                  }
                  className="inline-flex items-center gap-1 font-semibold text-[#8b6b4a] dark:text-[#d6b38a]"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {t.status}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* Progress Updates */}
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-bold">Progress Updates &amp; Client Feedback</h3>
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
              <Send className="w-3.5 h-3.5" /> Post Update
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

        {/* Files */}
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Project Files (Versioned)</h3>
            <label className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold btn-espresso rounded-full cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Upload
              <input type="file" onChange={uploadFile} className="hidden" />
            </label>
          </div>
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
