"use client";

import { useState } from "react";
import { CALIBRATION_ROADMAP_PRESET } from "@/lib/task-importer";

interface BulkTaskImportModalProps {
  open: boolean;
  onClose: () => void;
  businessId: string;
  projectId?: string;
  clientId?: string;
  onSuccess: () => void;
}

export function BulkTaskImportModal({
  open,
  onClose,
  businessId,
  projectId,
  clientId,
  onSuccess,
}: BulkTaskImportModalProps) {
  const [markdown, setMarkdown] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/tasks/bulk-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId,
          projectId,
          clientId,
          markdown,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to import tasks");
        return;
      }
      setMarkdown("");
      onSuccess();
      onClose();
    } catch {
      setError("Network error while importing tasks");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-2xl rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-slate-900 p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">Bulk Import Milestones &amp; Tasks</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            Close
          </button>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMarkdown(CALIBRATION_ROADMAP_PRESET)}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/20"
          >
            Load 10-Milestone Roadmap (107 Tasks)
          </button>
          <span className="text-[11px] text-slate-500">
            Paste Milestone headings and <code>- [ ] TASK — Title</code> lines. Order is preserved.
          </span>
        </div>

        <form onSubmit={handleImport} className="space-y-3">
          <textarea
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
            rows={12}
            placeholder={"Milestone 1 — Security & Authentication\n- [ ] SEC-01 — Remove hardcoded credentials."}
            className="w-full rounded-lg border border-black/10 dark:border-white/15 bg-transparent p-3 text-xs font-mono"
            required
          />

          {error && <p className="text-xs text-rose-500">{error}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs rounded-lg border border-black/10 dark:border-white/15"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !markdown.trim()}
              className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 disabled:opacity-50"
            >
              {loading ? "Importing..." : "Import in Order"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
