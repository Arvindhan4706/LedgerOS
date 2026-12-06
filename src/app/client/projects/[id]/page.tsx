"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Link2, ExternalLink, Download, CheckCircle2 } from "lucide-react";
import { ClientShell } from "@/components/ClientShell";
import { AlertBanner, StatusBadge } from "@/components/UiPrimitives";

function ClientProjectDetailInner({ projectId }: { projectId: string }) {
  const [data, setData] = useState<{
    project: Record<string, unknown>;
    milestones: Array<Record<string, string>>;
    tasks: Array<Record<string, string>>;
    updates: Array<Record<string, string>>;
    files: Array<Record<string, string>>;
    links: Array<Record<string, string>>;
  } | null>(null);
  const [feedbackTitle, setFeedbackTitle] = useState("");
  const [feedbackBody, setFeedbackBody] = useState("");
  const [rating, setRating] = useState("5");
  const [completionFeedback, setCompletionFeedback] = useState("");
  const [msg, setMsg] = useState("");

  const load = async () => {
    const res = await fetch(`/api/projects/${projectId}`);
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    load();
  }, [projectId]);

  const postAction = async (payload: Record<string, unknown>, successMsg?: string) => {
    const res = await fetch(`/api/projects/${projectId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      if (successMsg) setMsg(successMsg);
      load();
    }
  };

  if (!data) return <div className="p-8 text-xs text-slate-400">Loading project...</div>;
  const p = data.project;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/client/projects" className="p-2 rounded-lg border border-black/10 dark:border-white/15">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold">{String(p.name)}</h2>
              <StatusBadge status={String(p.status)} />
            </div>
            <p className="text-xs text-slate-500">Progress: {Number(p.progressPercent)}%</p>
          </div>
        </div>
      </div>

      {msg && <AlertBanner variant="success" message={msg} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Milestones & Approval */}
        <div className="glass-card rounded-3xl p-5 space-y-3">
          <h3 className="text-sm font-bold">Milestones</h3>
          {data.milestones.length === 0 ? (
            <p className="text-xs text-slate-400">No milestones added yet.</p>
          ) : (
            <ul className="space-y-2.5 text-xs">
              {data.milestones.map((m) => (
                <li key={m.id} className="p-3 rounded-lg bg-white/45 dark:bg-white/5 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold">{m.title}</span>
                    <StatusBadge status={m.status || "pending"} />
                  </div>
                  {m.status === "awaiting_approval" && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          postAction(
                            { action: "client_milestone_decision", milestoneId: m.id, decision: "approved" },
                            "Milestone approved!"
                          )
                        }
                        className="px-3 py-1 font-semibold text-white bg-emerald-600 rounded"
                      >
                        Approve Milestone
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const note = prompt("Describe requested changes:") || "Please revise";
                          postAction(
                            {
                              action: "client_milestone_decision",
                              milestoneId: m.id,
                              decision: "changes_requested",
                              note,
                            },
                            "Revision request sent."
                          );
                        }}
                        className="px-3 py-1 font-semibold text-rose-600 border border-rose-200 rounded"
                      >
                        Request Changes
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Tasks */}
        <div className="glass-card rounded-3xl p-5 space-y-3">
          <h3 className="text-sm font-bold">Task Progress</h3>
          {data.tasks.length === 0 ? (
            <p className="text-xs text-slate-400">No tasks listed yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {data.tasks.map((t) => (
                <li key={t.id} className="flex justify-between p-2.5 rounded border border-black/5 dark:border-white/10">
                  <span>{t.title}</span>
                  <StatusBadge status={t.status || "todo"} />
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Live preview */}
        <div className="glass-card rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Live preview</h3>
            <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-600">Your app</span>
          </div>
          {data.links.length === 0 ? (
            <p className="text-xs text-slate-400">The live preview will appear here when it is ready.</p>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-black/10 dark:border-white/10 bg-white">
              <iframe
                src={data.links[0]?.id ? `/api/client-portal/prototype/${data.links[0].id}` : undefined}
                title="Live application preview"
                sandbox="allow-scripts allow-forms allow-same-origin"
                className="w-full h-[520px] border-0"
              />
            </div>
          )}
          {data.links.length > 0 && (
            <div className="pt-2 border-t border-black/8 dark:border-white/10 space-y-2">
              <p className="text-xs font-semibold">Shared link details</p>
              {data.links.map((l) => (
                <div key={l.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate">{l.title}</span>
                  {l.url ? (
                    <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-[#8b6b4a] font-semibold shrink-0">Open</a>
                  ) : (
                    <span className="text-[11px] text-emerald-600 font-semibold shrink-0">Embedded</span>
                  )}
                </div>
              ))}
            </div>
          )}
          {data.files.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-black/8 dark:border-white/10">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Files</div>
              <ul className="space-y-2 text-xs">
                {data.files.map((f) => (
                  <li key={f.id} className="flex justify-between p-2.5 rounded border border-black/5 dark:border-white/10">
                    <span>
                      {f.fileName} <span className="text-slate-400 font-mono">v{f.version}</span>
                    </span>
                    <a href={`/api/projects/${projectId}/files/${f.id}`} className="inline-flex items-center gap-1 text-[#8b6b4a] dark:text-[#d6b38a] font-semibold">
                      <Download className="w-3.5 h-3.5" /> Download
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Feedback & Revision Requests */}
        <div className="glass-card rounded-3xl p-5 space-y-3">
          <h3 className="text-sm font-bold">Updates &amp; Feedback</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              postAction(
                { action: "post_update", title: feedbackTitle, body: feedbackBody, updateType: "revision_request" },
                "Feedback submitted."
              );
              setFeedbackTitle("");
              setFeedbackBody("");
            }}
            className="space-y-2 text-xs"
          >
            <input
              required
              placeholder="Feedback / Revision Subject"
              value={feedbackTitle}
              onChange={(e) => setFeedbackTitle(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15"
            />
            <textarea
              required
              rows={2}
              placeholder="Write feedback or revision notes..."
              value={feedbackBody}
              onChange={(e) => setFeedbackBody(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15"
            />
            <button type="submit" className="px-3 py-1.5 font-semibold btn-espresso rounded-full">
              Submit Feedback
            </button>
          </form>
          <ul className="space-y-2 text-xs">
            {data.updates.map((u) => (
              <li key={u.id} className="p-2.5 rounded-lg bg-white/45 dark:bg-white/5">
                <div className="font-semibold">{u.title}</div>
                <p className="text-slate-500 mt-0.5">{u.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Confirm Project Completion */}
      {!p.completedConfirmedAt && (
        <div className="glass-card rounded-3xl p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Confirm Project Completion
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              className="px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            >
              <option value="5">5 / 5 — Excellent</option>
              <option value="4">4 / 5 — Great</option>
              <option value="3">3 / 5 — Good</option>
              <option value="2">2 / 5 — Fair</option>
              <option value="1">1 / 5 — Needs Improvement</option>
            </select>
            <input
              placeholder="Final review or testimonial (Optional)"
              value={completionFeedback}
              onChange={(e) => setCompletionFeedback(e.target.value)}
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
            />
          </div>
          <button
            type="button"
            onClick={() =>
              postAction(
                {
                  action: "confirm_completion",
                  rating: Number(rating),
                  feedback: completionFeedback || undefined,
                },
                "Project completion confirmed!"
              )
            }
            className="px-4 py-2 font-semibold text-white bg-emerald-600 rounded-lg"
          >
            Confirm Project Completed
          </button>
        </div>
      )}
    </div>
  );
}

export default function ClientProjectDetailPage() {
  const params = useParams<{ id: string }>();
  return (
    <ClientShell title="Project Details">
      {() => <ClientProjectDetailInner projectId={params.id} />}
    </ClientShell>
  );
}
