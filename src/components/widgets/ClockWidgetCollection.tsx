"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Clock,
  Plus,
  Settings,
  Trash2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from "lucide-react";
import {
  WIDGET_CATALOG,
  createDefaultWidget,
  getDefaultDashboardWidgets,
  type WidgetConfig,
  type WidgetKind,
} from "@/lib/clock-widgets";
import { ClockRenderer } from "./ClockRenderers";
import { TimeManagementRenderer } from "./TimeManagementWidgets";
import { Modal } from "@/components/UiPrimitives";

const CLOCK_KINDS = new Set<WidgetKind>([
  "analog",
  "digital",
  "flip",
  "word",
  "led",
  "binary",
  "world",
  "circular",
]);

export function ClockWidgetCollection({ businessId }: { businessId: string }) {
  const storageKey = `ledgeros_clock_widgets_${businessId}`;
  const [widgets, setWidgets] = useState<WidgetConfig[]>(() => {
    if (typeof window === "undefined") return getDefaultDashboardWidgets();
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as WidgetConfig[]) : getDefaultDashboardWidgets();
    } catch {
      return getDefaultDashboardWidgets();
    }
  });
  const [now, setNow] = useState(() => new Date());
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [previewKind, setPreviewKind] = useState<WidgetKind>("analog");
  const [editingWidget, setEditingWidget] = useState<WidgetConfig | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = setInterval(tick, 1000);
    const onVis = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const persistWidgets = useCallback(
    (next: WidgetConfig[]) => {
      setWidgets(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    },
    [storageKey]
  );

  const handleNotify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 5000);
  }, []);

  const moveWidget = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= widgets.length) return;
    const next = [...widgets];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item!);
    persistWidgets(next);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-[#8b6b4a]" />
          <h2 className="text-sm font-bold tracking-tight">Clock &amp; Time Widgets</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => persistWidgets(getDefaultDashboardWidgets())}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-black/10 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Restore Defaults
          </button>
          <button
            type="button"
            onClick={() => setCatalogOpen(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg btn-espresso"
          >
            <Plus className="w-3.5 h-3.5" /> Add Widget
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
          {toast}
        </div>
      )}

      {widgets.length === 0 ? (
        <div className="glass-card rounded-3xl p-6 text-center text-xs text-slate-500">
          No clock or time widgets added yet. Click &ldquo;Add Widget&rdquo; to customize your workspace.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {widgets.map((w, idx) => {
            const colSpan =
              w.size === "lg" ? "md:col-span-2 lg:col-span-3" : w.size === "md" ? "md:col-span-2 lg:col-span-2" : "";
            const themeClass =
              w.theme === "dark"
                ? "bg-slate-900 text-white border-slate-800"
                : w.theme === "light"
                ? "bg-white text-slate-900 border-slate-200"
                : "glass-card";

            return (
              <div key={w.id} className={`rounded-3xl p-4 border border-black/5 dark:border-white/10 ${colSpan} ${themeClass}`}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                    {w.title}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveWidget(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Move widget left"
                      className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveWidget(idx, 1)}
                      disabled={idx === widgets.length - 1}
                      aria-label="Move widget right"
                      className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingWidget(w)}
                      aria-label="Widget settings"
                      className="p-1 text-slate-400 hover:text-slate-700"
                    >
                      <Settings className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => persistWidgets(widgets.filter((item) => item.id !== w.id))}
                      aria-label="Remove widget"
                      className="p-1 text-rose-500 hover:bg-rose-500/10 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {CLOCK_KINDS.has(w.kind) ? (
                  <ClockRenderer
                    widget={w}
                    now={now}
                    onUpdateWidget={(next) =>
                      persistWidgets(widgets.map((item) => (item.id === next.id ? next : item)))
                    }
                  />
                ) : (
                  <TimeManagementRenderer
                    widget={w}
                    businessId={businessId}
                    onNotify={handleNotify}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add Widget Catalog + Live Preview Modal */}
      <Modal open={catalogOpen} onClose={() => setCatalogOpen(false)} title="Add Clock or Time Widget">
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-52 overflow-y-auto pr-1">
            {WIDGET_CATALOG.map((item) => (
              <button
                key={item.kind}
                type="button"
                onClick={() => setPreviewKind(item.kind)}
                className={`p-2.5 rounded-xl border text-left transition-colors ${
                  previewKind === item.kind
                    ? "border-[#8b6b4a] bg-[#8b6b4a]/10"
                    : "border-black/10 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/5"
                }`}
              >
                <div className="font-semibold">{item.label}</div>
                <div className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">{item.description}</div>
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-black/10 dark:border-white/15 p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1">Live Preview</div>
            {CLOCK_KINDS.has(previewKind) ? (
              <ClockRenderer widget={createDefaultWidget(previewKind, "preview")} now={now} />
            ) : (
              <TimeManagementRenderer
                widget={createDefaultWidget(previewKind, "preview")}
                businessId={businessId}
                onNotify={handleNotify}
              />
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCatalogOpen(false)}
              className="px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                persistWidgets([...widgets, createDefaultWidget(previewKind)]);
                setCatalogOpen(false);
              }}
              className="px-4 py-1.5 rounded-lg btn-espresso font-semibold"
            >
              Add to Dashboard
            </button>
          </div>
        </div>
      </Modal>

      {/* Widget Customization Modal */}
      <Modal
        open={Boolean(editingWidget)}
        onClose={() => setEditingWidget(null)}
        title={`Customize ${editingWidget?.title || "Widget"}`}
      >
        {editingWidget && (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">Title</label>
              <input
                type="text"
                value={editingWidget.title}
                onChange={(e) => setEditingWidget({ ...editingWidget, title: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Size</label>
                <select
                  value={editingWidget.size}
                  onChange={(e) =>
                    setEditingWidget({ ...editingWidget, size: e.target.value as "sm" | "md" | "lg" })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
                >
                  <option value="sm">Small (1 col)</option>
                  <option value="md">Medium (2 cols)</option>
                  <option value="lg">Large (Full width)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Hour Format</label>
                <select
                  value={editingWidget.hourFormat}
                  onChange={(e) =>
                    setEditingWidget({ ...editingWidget, hourFormat: e.target.value as "12" | "24" })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
                >
                  <option value="12">12-hour (AM/PM)</option>
                  <option value="24">24-hour</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editingWidget.showSeconds}
                  onChange={(e) => setEditingWidget({ ...editingWidget, showSeconds: e.target.checked })}
                />
                Show seconds
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editingWidget.showDate}
                  onChange={(e) => setEditingWidget({ ...editingWidget, showDate: e.target.checked })}
                />
                Show date
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editingWidget.showWeekday}
                  onChange={(e) => setEditingWidget({ ...editingWidget, showWeekday: e.target.checked })}
                />
                Show weekday
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editingWidget.animate}
                  onChange={(e) => setEditingWidget({ ...editingWidget, animate: e.target.checked })}
                />
                Enable animations
              </label>
            </div>

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setEditingWidget(createDefaultWidget(editingWidget.kind, editingWidget.id))}
                className="px-3 py-1.5 rounded-lg border border-black/10 dark:border-white/15"
              >
                Reset Widget
              </button>
              <button
                type="button"
                onClick={() => {
                  persistWidgets(
                    widgets.map((item) => (item.id === editingWidget.id ? editingWidget : item))
                  );
                  setEditingWidget(null);
                }}
                className="px-4 py-1.5 rounded-lg btn-espresso font-semibold"
              >
                Save Changes
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
