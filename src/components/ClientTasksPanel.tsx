"use client";

import React, { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  ListChecks,
  MessageSquare,
  Pencil,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import { AlertBanner, EmptyState, Modal, StatusBadge } from "@/components/UiPrimitives";
import { BulkTaskImportModal } from "@/components/BulkTaskImportModal";
import { toDateKey, todayKey } from "@/lib/date";

interface TaskComment {
  id: string;
  authorRole: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface ClientTask {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  dueDate: string | null;
  createdAt: string;
  comments: TaskComment[];
}

const STATUS_LABEL: Record<string, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  review: "In Review",
  done: "Done",
};

const PRIORITY_STYLE: Record<string, string> = {
  high: "bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300",
  medium: "bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300",
  low: "bg-black/5 text-[#5c554e] border-black/10 dark:bg-white/10 dark:text-[#b7afa6] dark:border-white/15",
};

/**
 * Owner-side task manager for one client: create/edit/delete tasks,
 * move them through the workflow, and reply to client feedback.
 */
export function ClientTasksPanel({
  businessId,
  clientId,
}: {
  businessId: string;
  clientId: string;
}) {
  const [tasks, setTasks] = useState<ClientTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ClientTask | null>(null);
  const [saving, setSaving] = useState(false);

  const [commentBody, setCommentBody] = useState("");
  const [sending, setSending] = useState(false);

  const load = async () => {
    try {
      const res = await fetch(
        `/api/client-tasks?businessId=${businessId}&clientId=${clientId}`
      );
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
  }, [businessId, clientId]);

  const doneCount = tasks.filter((t) => t.status === "done").length;
  const pct = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget as HTMLFormElement);
    const title = (fd.get("title") as string)?.trim();
    const description = (fd.get("description") as string)?.trim();
    const status = fd.get("status") as string;
    const priority = fd.get("priority") as string;
    const dueDate = fd.get("dueDate") as string;

    if (!title) return setError("Title is required.");

    setSaving(true);
    setError("");
    try {
      const res = editing
        ? await fetch(`/api/client-tasks/${editing.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              businessId,
              title,
              description: description || null,
              status,
              priority,
              dueDate: dueDate || null,
            }),
          })
        : await fetch("/api/client-tasks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              businessId,
              clientId,
              title,
              description: description || undefined,
              status,
              priority,
              dueDate: dueDate || null,
            }),
          });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to save task.");
        return;
      }
      setModalOpen(false);
      setEditing(null);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (task: ClientTask, status: string) => {
    if (status === task.status) return;
    const res = await fetch(`/api/client-tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ businessId, status }),
    });
    if (res.ok) await load();
  };

  const handleDelete = async (task: ClientTask) => {
    if (!confirm(`Delete "${task.title}" and its feedback thread?`)) return;
    const res = await fetch(`/api/client-tasks/${task.id}?businessId=${businessId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      if (expandedId === task.id) setExpandedId(null);
      await load();
    }
  };

  const sendComment = async (taskId: string) => {
    const body = commentBody.trim();
    if (!body) return;
    setSending(true);
    setError("");
    try {
      const res = await fetch(`/api/client-tasks/${taskId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, businessId }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to post reply.");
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
      <div className="py-10 text-center text-xs text-slate-400 animate-pulse">
        Loading tasks...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && <AlertBanner variant="error" message={error} />}

      {/* Header + progress */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-[220px] flex-1">
          <div className="flex items-baseline gap-2">
            <h3 className="text-sm font-bold">Tasks &amp; Process</h3>
            <span className="text-[11px] text-[#5c554e] dark:text-[#b7afa6] tabular-nums">
              {doneCount}/{tasks.length} completed
            </span>
          </div>
          <div className="mt-2 h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#8b6b4a] to-[#d6b38a] transition-[width] duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-full border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/20"
          >
            Bulk Import
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setError("");
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold btn-espresso rounded-full"
          >
            <Plus className="w-3.5 h-3.5" /> New Task
          </button>
        </div>
      </div>

      <BulkTaskImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        businessId={businessId}
        clientId={clientId}
        onSuccess={load}
      />

      {/* Task list */}
      {tasks.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="w-5 h-5" />}
          title="No tasks yet"
          description="Create the first task to share this client's process. The client sees every task in their portal and can leave change requests here."
          action={
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold btn-espresso rounded-full"
            >
              <Plus className="w-3.5 h-3.5" /> Create Task
            </button>
          }
        />
      ) : (
        <ul className="space-y-2.5">
          {tasks.map((task) => {
            const open = expandedId === task.id;
            const dueKey = task.dueDate ? toDateKey(task.dueDate) : null;
            const overdue =
              dueKey && task.status !== "done" && dueKey < todayKey();
            return (
              <li
                key={task.id}
                className="rounded-2xl border border-black/8 dark:border-white/10 bg-white/60 dark:bg-white/5 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => {
                    setExpandedId(open ? null : task.id);
                    setCommentBody("");
                  }}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-white/70 dark:hover:bg-white/8 transition-colors"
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
                        overdue ? "text-rose-600 font-semibold" : "text-[#5c554e] dark:text-[#b7afa6]"
                      }`}
                    >
                      {overdue ? "Overdue · " : "Due "}
                      {dueKey}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#5c554e] dark:text-[#b7afa6]">
                    <MessageSquare className="w-3.5 h-3.5" />
                    {task.comments.length}
                  </span>
                  {open ? (
                    <ChevronUp className="w-4 h-4 text-[#5c554e]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#5c554e]" />
                  )}
                </button>

                {open && (
                  <div className="border-t border-black/8 dark:border-white/10 px-4 py-4 space-y-4">
                    {/* Details + controls */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex-1 min-w-[200px] space-y-1.5">
                        {task.description && (
                          <p className="text-xs text-[#5c554e] dark:text-[#b7afa6] whitespace-pre-wrap">
                            {task.description}
                          </p>
                        )}
                        <div className="flex items-center gap-2 text-[11px] text-[#5c554e] dark:text-[#b7afa6]">
                          <span>Created {toDateKey(task.createdAt)}</span>
                          <span>·</span>
                          <span className="capitalize">{task.priority} priority</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          value={task.status}
                          onChange={(e) => setStatus(task, e.target.value)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 focus:outline-none"
                          aria-label="Task status"
                        >
                          {Object.entries(STATUS_LABEL).map(([val, label]) => (
                            <option key={val} value={val}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(task);
                            setError("");
                            setModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-[#5c554e] hover:text-[#8b6b4a] hover:bg-black/5 dark:hover:bg-white/10"
                          title="Edit task"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(task)}
                          className="p-1.5 rounded-lg text-[#5c554e] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                          title="Delete task"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Feedback thread */}
                    <div className="space-y-2.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#8b6b4a] dark:text-[#d6b38a]">
                        Feedback Thread
                      </div>
                      {task.comments.length === 0 ? (
                        <p className="text-[11px] text-slate-400">
                          No feedback yet. The client can request changes from their portal.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {task.comments.map((c) => (
                            <li
                              key={c.id}
                              className={`max-w-[85%] p-2.5 rounded-xl text-xs ${
                                c.authorRole === "owner"
                                  ? "ml-auto bg-[#24211e] text-white dark:bg-[#f5f2ed] dark:text-[#1f1c19]"
                                  : "mr-auto bg-black/5 dark:bg-white/10"
                              }`}
                            >
                              <div className="flex items-center gap-1.5 mb-1 opacity-70 text-[10px] font-semibold">
                                <span>{c.authorName}</span>
                                <span>·</span>
                                <span className="capitalize">{c.authorRole}</span>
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
                          placeholder="Reply to the client..."
                          className="flex-1 px-3 py-2 text-xs rounded-lg border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 focus:outline-none focus:ring-2 focus:ring-[#8b6b4a]/40"
                        />
                        <button
                          type="submit"
                          disabled={sending || !commentBody.trim()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold btn-espresso rounded-full disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" /> Reply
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

      {/* Create / Edit modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        title={editing ? "Edit Task" : "New Task"}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Title *</label>
            <input
              name="title"
              defaultValue={editing?.title || ""}
              required
              placeholder="e.g. Design homepage concepts"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 focus:outline-none focus:ring-2 focus:ring-[#8b6b4a]/40"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Description</label>
            <textarea
              name="description"
              defaultValue={editing?.description || ""}
              rows={3}
              placeholder="What does this task involve? The client sees this."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 focus:outline-none focus:ring-2 focus:ring-[#8b6b4a]/40"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Status</label>
              <select
                name="status"
                defaultValue={editing?.status || "todo"}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 focus:outline-none"
              >
                {Object.entries(STATUS_LABEL).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Priority</label>
              <select
                name="priority"
                defaultValue={editing?.priority || "medium"}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Due Date</label>
            <input
              name="dueDate"
              type="date"
              defaultValue={editing?.dueDate ? toDateKey(editing.dueDate) : ""}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 text-sm font-semibold btn-espresso rounded-full disabled:opacity-60"
          >
            {saving ? "Saving..." : editing ? "Update Task" : "Create Task"}
          </button>
        </form>
      </Modal>
    </div>
  );
}
