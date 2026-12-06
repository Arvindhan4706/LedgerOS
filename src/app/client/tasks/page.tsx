"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, ListChecks, Send } from "lucide-react";
import { ClientShell } from "@/components/ClientShell";
import { StatusBadge } from "@/components/UiPrimitives";
import { toDateKey, todayKey } from "@/lib/date";

interface TaskComment {
  id: string;
  authorRole: string;
  authorName: string;
  body: string;
  createdAt: string;
}

interface ClientTask {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  dueDate: string | null;
  createdAt: string;
  comments: TaskComment[];
}

const STATUS_FILTERS = [
  { id: "all", label: "All" },
  { id: "todo", label: "To Do" },
  { id: "in_progress", label: "In Progress" },
  { id: "review", label: "In Review" },
  { id: "done", label: "Done" },
];

const PRIORITY_STYLE: Record<string, string> = {
  high: "bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300",
  medium: "bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300",
  low: "bg-black/5 text-[#5c554e] border-black/10 dark:bg-white/10 dark:text-[#b7afa6] dark:border-white/15",
};

function ClientTasksInner() {
  const [tasks, setTasks] = useState<ClientTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [commentBody, setCommentBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    try {
      const res = await fetch("/api/client-tasks");
      if (res.ok) {
        const d = await res.json();
        setTasks(d.tasks || []);
      } else {
        setError("Failed to load tasks.");
      }
    } catch {
      setError("Failed to load tasks.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doneCount = tasks.filter((t) => t.status === "done").length;
  const pct = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;
  const visible =
    filter === "all" ? tasks : tasks.filter((t) => t.status === filter);

  const sendComment = async (taskId: string) => {
    const body = commentBody.trim();
    if (!body) return;
    setSending(true);
    setError("");
    try {
      const res = await fetch(`/api/client-tasks/${taskId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to send feedback.");
        return;
      }
      setCommentBody("");
      await load();
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-xs text-slate-400 animate-pulse">
        Loading your tasks...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="p-3.5 rounded-2xl border bg-rose-500/15 text-rose-800 border-rose-500/30 text-xs dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Progress summary */}
      <div className="glass-card rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-editorial text-lg font-medium text-[#1f1c19] dark:text-[#f5f2ed]">
              Project Process
            </h3>
            <p className="text-[11px] text-[#5c554e] dark:text-[#b7afa6] mt-0.5">
              {tasks.length === 0
                ? "No tasks have been shared with you yet."
                : `${doneCount} of ${tasks.length} tasks completed`}
            </p>
          </div>
          <span className="text-2xl font-bold font-mono-num text-[#8b6b4a] dark:text-[#d6b38a]">
            {pct}%
          </span>
        </div>
        {tasks.length > 0 && (
          <div className="mt-3 h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#8b6b4a] to-[#d6b38a] transition-[width] duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-full glass-pill w-fit">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors ${
              filter === f.id
                ? "bg-[#24211e] text-white dark:bg-white dark:text-[#1f1c19]"
                : "text-[#5c554e] dark:text-[#b7afa6] hover:bg-white/60 dark:hover:bg-white/10"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Task list */}
      {visible.length === 0 ? (
        <div className="glass-card rounded-3xl p-10 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-[#24211e] text-white dark:bg-white dark:text-[#1f1c19] flex items-center justify-center mb-3">
            <ListChecks className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-[#1f1c19] dark:text-white">
            {tasks.length === 0 ? "No tasks yet" : "Nothing here"}
          </h3>
          <p className="text-xs text-[#5c554e] dark:text-[#b7afa6] mt-1">
            {tasks.length === 0
              ? "Your freelancer will share tasks and progress here."
              : "No tasks match this filter."}
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {visible.map((task) => {
            const open = expandedId === task.id;
            const dueKey = task.dueDate ? toDateKey(task.dueDate) : null;
            const overdue =
              dueKey && task.status !== "done" && dueKey < todayKey();
            return (
              <li
                key={task.id}
                className="glass-card rounded-3xl overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => {
                    setExpandedId(open ? null : task.id);
                    setCommentBody("");
                  }}
                  className="w-full flex items-center gap-3 px-5 py-4 text-left hover:bg-white/50 dark:hover:bg-white/5 transition-colors"
                >
                  <StatusBadge status={task.status} />
                  <span className="flex-1 min-w-0 text-sm font-medium text-[#1f1c19] dark:text-[#f5f2ed] truncate">
                    {task.title}
                  </span>
                  <span
                    className={`hidden sm:inline-flex px-2 py-0.5 rounded-full border text-[10px] font-semibold capitalize ${
                      PRIORITY_STYLE[task.priority] || PRIORITY_STYLE.medium
                    }`}
                  >
                    {task.priority}
                  </span>
                  {dueKey && (
                    <span
                      className={`text-[11px] tabular-nums ${
                        overdue
                          ? "text-rose-600 font-semibold"
                          : "text-[#5c554e] dark:text-[#b7afa6]"
                      }`}
                    >
                      {overdue ? "Overdue · " : "Due "}
                      {dueKey}
                    </span>
                  )}
                  <span className="text-[11px] text-[#5c554e] dark:text-[#b7afa6]">
                    {task.comments.length} note{task.comments.length === 1 ? "" : "s"}
                  </span>
                  {open ? (
                    <ChevronUp className="w-4 h-4 text-[#5c554e]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#5c554e]" />
                  )}
                </button>

                {open && (
                  <div className="border-t border-black/8 dark:border-white/10 px-5 py-4 space-y-4">
                    {task.description && (
                      <p className="text-xs text-[#5c554e] dark:text-[#b7afa6] whitespace-pre-wrap">
                        {task.description}
                      </p>
                    )}
                    <div className="flex items-center gap-3 text-[11px] text-[#5c554e] dark:text-[#b7afa6]">
                      <span className="capitalize">{task.priority} priority</span>
                      {dueKey && <span>· Due {dueKey}</span>}
                      <span>· Started {toDateKey(task.createdAt)}</span>
                    </div>

                    {/* Feedback thread */}
                    <div className="space-y-2.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#8b6b4a] dark:text-[#d6b38a]">
                        Discussion &amp; Change Requests
                      </div>
                      {task.comments.length === 0 ? (
                        <p className="text-[11px] text-slate-400">
                          No messages yet. Use the box below to request changes or
                          leave feedback.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {task.comments.map((c) => (
                            <li
                              key={c.id}
                              className={`max-w-[85%] p-2.5 rounded-xl text-xs ${
                                c.authorRole === "client"
                                  ? "ml-auto bg-[#24211e] text-white dark:bg-[#f5f2ed] dark:text-[#1f1c19]"
                                  : "mr-auto bg-black/5 dark:bg-white/10"
                              }`}
                            >
                              <div className="flex items-center gap-1.5 mb-1 opacity-70 text-[10px] font-semibold">
                                <span>{c.authorName}</span>
                                <span>·</span>
                                <span>{new Date(c.createdAt).toLocaleString()}</span>
                              </div>
                              <div className="whitespace-pre-wrap">{c.body}</div>
                            </li>
                          ))}
                        </ul>
                      )}
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          sendComment(task.id);
                        }}
                        className="flex gap-2"
                      >
                        <input
                          type="text"
                          value={commentBody}
                          onChange={(e) => setCommentBody(e.target.value)}
                          placeholder="Request a change or leave feedback..."
                          className="flex-1 px-3.5 py-2 text-xs rounded-full border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 focus:outline-none focus:ring-2 focus:ring-[#8b6b4a]/40"
                        />
                        <button
                          type="submit"
                          disabled={sending || !commentBody.trim()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold btn-espresso rounded-full disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" /> Send
                        </button>
                      </form>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function ClientTasksPage() {
  return (
    <ClientShell title="My Tasks">{() => <ClientTasksInner />}</ClientShell>
  );
}
