"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
  CheckCircle2,
  Clock,
  Trash2,
  Pencil,
  CalendarDays,
} from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { AlertBanner, Modal } from "@/components/UiPrimitives";
import { parseLocalDate, toDateKey } from "@/lib/date";

interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  type: string;
  status: string;
  startDate: string;
  endDate: string | null;
  allDay: boolean;
  projectId: string | null;
  clientId: string | null;
}

interface InvoiceEvent {
  id: string;
  title: string;
  date: string;
  type: string;
  amount: string;
  currency: string;
  href: string;
}

interface ProjectTask {
  id: string;
  title: string;
  dueDate: string | null;
  status: string;
  projectName: string;
  clientName: string;
}

type MergedEvent = CalendarEvent & {
  source: "calendar" | "invoice" | "task";
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const DAY_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function getMonthDays(year: number, month: number): Date[] {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const start = new Date(firstDay);
  start.setDate(firstDay.getDate() - firstDay.getDay());
  const end = new Date(lastDay);
  end.setDate(lastDay.getDate() + (6 - lastDay.getDay()));
  const days: Date[] = [];
  let current = new Date(start);
  while (current <= end) {
    days.push(new Date(current));
    current.setDate(current.getDate() + 1);
  }
  return days;
}

function fmtKey(d: Date): string {
  return toDateKey(d);
}

const TYPE_DOT: Record<string, string> = {
  calendar: "bg-amber-500",
  invoice: "bg-sky-500",
  task: "bg-violet-500",
};

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  completed: "Completed",
  cancelled: "Cancelled",
  overdue: "Overdue",
  todo: "To Do",
  in_progress: "In Progress",
  done: "Done",
};

function CalendarInner({ business }: { business: ActiveBusiness }) {
  const [view, setView] = useState<"year" | "month">("month");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<string>(fmtKey(new Date()));
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [invoiceEvents, setInvoiceEvents] = useState<InvoiceEvent[]>([]);
  const [taskEvents, setTaskEvents] = useState<ProjectTask[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<MergedEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const eventsByDate = useMemo(() => {
    const map = new Map<string, MergedEvent[]>();
    const add = (dateStr: string, ev: MergedEvent) => {
      const arr = map.get(dateStr) || [];
      arr.push(ev);
      map.set(dateStr, arr);
    };

    for (const ev of events) {
      add(fmtKey(new Date(ev.startDate)), { ...ev, source: "calendar" });
    }
    for (const inv of invoiceEvents) {
      add(toDateKey(inv.date), {
        id: `inv-${inv.id}`,
        title: inv.title,
        description: null,
        type: inv.type,
        status: inv.type === "overdue" ? "overdue" : "pending",
        startDate: inv.date,
        endDate: null,
        allDay: true,
        projectId: null,
        clientId: null,
        source: "invoice",
      });
    }
    for (const task of taskEvents) {
      if (!task.dueDate) continue;
      add(task.dueDate, {
        id: `task-${task.id}`,
        title: task.title,
        description: `${task.projectName} · ${task.clientName}`,
        type: "task",
        status: task.status,
        startDate: task.dueDate,
        endDate: null,
        allDay: true,
        projectId: null,
        clientId: null,
        source: "task",
      });
    }
    return map;
  }, [events, invoiceEvents, taskEvents]);

  const getDayEvents = (dateStr: string) => eventsByDate.get(dateStr) || [];

  const loadData = async () => {
    setLoading(true);
    try {
      const [calRes, invRes, projRes] = await Promise.all([
        fetch(`/api/calendar?businessId=${business.id}`),
        fetch(`/api/reports?businessId=${business.id}`),
        fetch(`/api/projects?businessId=${business.id}`),
      ]);

      if (calRes.ok) {
        const d = await calRes.json();
        setEvents(d.events || []);
      }
      if (invRes.ok) {
        const d = await invRes.json();
        setInvoiceEvents(d.calendarEvents || []);
      }
      if (projRes.ok) {
        const d = await projRes.json();
        const projects = d.projects || [];
        const tasks: ProjectTask[] = [];
        for (const p of projects) {
          const taskRes = await fetch(`/api/projects/${p.id}?businessId=${business.id}`);
          if (taskRes.ok) {
            const td = await taskRes.json();
            for (const t of td.tasks || []) {
              tasks.push({
                id: t.id,
                title: t.title,
                dueDate: t.dueDate ? toDateKey(t.dueDate) : null,
                status: t.status,
                projectName: p.name,
                clientName: p.clientName || "Client",
              });
            }
          }
        }
        setTaskEvents(tasks);
      }
    } catch {
      setError("Failed to load calendar data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [business.id]);

  const handleDateClick = (date: Date) => {
    setSelectedDate(fmtKey(date));
    setEditingEvent(null);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget as HTMLFormElement);
    const title = (fd.get("title") as string)?.trim();
    const description = (fd.get("description") as string)?.trim();
    const type = fd.get("type") as string;
    const startDate = fd.get("startDate") as string;

    if (!title) return setError("Title is required.");
    if (!startDate) return setError("Date is required.");

    setSaving(true);
    try {
      const res = await fetch("/api/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: business.id,
          title,
          description: description || null,
          type,
          status: "pending",
          startDate,
          endDate: null,
          allDay: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) return setError(data.error || "Failed to create event");
      setModalOpen(false);
      setEditingEvent(null);
      loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (ev: MergedEvent) => {
    if (ev.source !== "calendar") return;
    setSaving(true);
    try {
      const next = ev.status === "completed" ? "pending" : "completed";
      const res = await fetch(`/api/calendar/${ev.id}?businessId=${business.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId: business.id, status: next }),
      });
      if (!res.ok) return setError("Failed to update event");
      loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = async (ev: MergedEvent) => {
    if (ev.source !== "calendar") return;
    if (!confirm("Delete this task?")) return;
    await fetch(`/api/calendar/${ev.id}?businessId=${business.id}`, { method: "DELETE" });
    loadData();
  };

  const monthDays = getMonthDays(year, month);
  const sidebarEvents = getDayEvents(selectedDate);
  const hasSidebarEvents = sidebarEvents.length > 0;

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="glass-pill px-5 py-2.5 rounded-full text-xs font-medium text-[#5c554e] animate-pulse">
          Loading calendar...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && <AlertBanner variant="error" message={error} />}

      <div className="flex flex-col xl:flex-row gap-4">
        {/* ============ CALENDAR GRID ============ */}
        <div className="flex-1 min-w-0 space-y-4">
          {/* Toolbar */}
          <div className="glass-card rounded-3xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentDate((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
                className="w-8 h-8 rounded-full glass-pill flex items-center justify-center text-[#24211e] dark:text-white hover:bg-white/80 dark:hover:bg-white/15 transition-colors"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h2 className="text-base font-bold tracking-tight min-w-[170px] text-center">
                {MONTHS[month]} {year}
              </h2>
              <button
                type="button"
                onClick={() => setCurrentDate((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
                className="w-8 h-8 rounded-full glass-pill flex items-center justify-center text-[#24211e] dark:text-white hover:bg-white/80 dark:hover:bg-white/15 transition-colors"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setCurrentDate(now);
                  setSelectedDate(fmtKey(now));
                }}
                className="ml-2 px-3.5 py-1.5 text-xs font-semibold rounded-full border border-black/10 dark:border-white/15 hover:bg-white/60 dark:hover:bg-white/10 transition-colors"
              >
                Today
              </button>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500" /> Tasks
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-sky-500" /> Invoices
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-violet-500" /> Projects
                </span>
              </div>
              <div className="flex glass-pill rounded-full p-1">
                <button
                  type="button"
                  onClick={() => setView("month")}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-all ${
                    view === "month"
                      ? "bg-[#24211e] text-white dark:bg-white dark:text-[#1f1c19]"
                      : "text-[#5c554e] dark:text-[#b7afa6]"
                  }`}
                >
                  Month
                </button>
                <button
                  type="button"
                  onClick={() => setView("year")}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-all ${
                    view === "year"
                      ? "bg-[#24211e] text-white dark:bg-white dark:text-[#1f1c19]"
                      : "text-[#5c554e] dark:text-[#b7afa6]"
                  }`}
                >
                  Year
                </button>
              </div>
            </div>
          </div>

          {/* Month View */}
          {view === "month" && (
            <div className="glass-card rounded-3xl overflow-hidden">
              <div className="grid grid-cols-7 border-b border-black/5 dark:border-white/10 bg-white/50 dark:bg-white/5">
                {DAY_HEADERS.map((day) => (
                  <div
                    key={day}
                    className="text-[11px] font-semibold uppercase tracking-widest text-[#6f675f] dark:text-[#b8afa6] py-3 text-center"
                  >
                    {day}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {monthDays.map((d) => {
                  const key = fmtKey(d);
                  const inMonth = d.getMonth() === month;
                  const isToday = key === fmtKey(new Date());
                  const isSelected = key === selectedDate;
                  const dayEvents = getDayEvents(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleDateClick(d)}
                      className={`relative text-left border-r border-b border-black/5 dark:border-white/10 p-2 min-h-[92px] transition-colors ${
                        !inMonth ? "bg-black/5 dark:bg-white/5" : "hover:bg-white/50 dark:hover:bg-white/5"
                      } ${isSelected ? "bg-[#8b6b4a]/10 dark:bg-[#d6b38a]/10 ring-1 ring-inset ring-[#8b6b4a] dark:ring-[#d6b38a]" : ""}`}
                    >
                      <span
                        className={`inline-flex w-6 h-6 items-center justify-center text-xs font-semibold rounded-full ${
                          isToday
                            ? "bg-[#24211e] text-white dark:bg-white dark:text-[#1f1c19]"
                            : inMonth
                              ? "text-slate-700 dark:text-slate-200"
                              : "text-slate-300 dark:text-slate-600"
                        }`}
                      >
                        {d.getDate()}
                      </span>

                      <div className="mt-1 space-y-1">
                        {dayEvents.slice(0, 3).map((ev) => (
                          <div
                            key={ev.id}
                            className={`flex items-center gap-1.5 text-[11px] leading-tight ${
                              ev.status === "completed" || ev.status === "done"
                                ? "text-slate-400 line-through"
                                : ev.status === "overdue"
                                  ? "text-rose-600 dark:text-rose-400 font-medium"
                                  : "text-slate-700 dark:text-slate-200"
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${TYPE_DOT[ev.source]}`} />
                            <span className="truncate">{ev.title}</span>
                          </div>
                        ))}
                        {dayEvents.length > 3 && (
                          <div className="text-[10px] text-slate-400 font-medium pl-3">
                            +{dayEvents.length - 3} more
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Year View */}
          {view === "year" && (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
              {MONTHS.map((m, idx) => {
                const days = getMonthDays(year, idx);
                const isCurrentMonth = idx === month;
                return (
                  <div
                    key={m}
                    className={`glass-card rounded-2xl p-3 ${
                      isCurrentMonth ? "ring-1 ring-[#8b6b4a]/40" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentDate(new Date(year, idx, 1));
                        setView("month");
                      }}
                      className="w-full text-left mb-2 hover:opacity-70 transition-opacity"
                    >
                      <span className="text-xs font-bold">{m}</span>
                      <span className="text-[10px] text-slate-400 ml-1">{year}</span>
                    </button>
                    <div className="grid grid-cols-7 gap-y-0.5 text-[10px]">
                      {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                        <div key={`${d}-${i}`} className="text-center text-slate-400 font-semibold pb-0.5">
                          {d}
                        </div>
                      ))}
                      {days.map((d) => {
                        const key = fmtKey(d);
                        const inMonth = d.getMonth() === idx;
                        const isToday = key === fmtKey(new Date());
                        const isSelected = key === selectedDate;
                        const evCount = getDayEvents(key).length;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              handleDateClick(d);
                              setCurrentDate(new Date(year, idx, 1));
                            }}
                            className={`flex items-center justify-center w-full aspect-square rounded-full transition-colors ${
                              isToday
                                ? "bg-[#24211e] text-white dark:bg-white dark:text-[#1f1c19] font-bold"
                                : isSelected
                                  ? "bg-[#8b6b4a]/15 dark:bg-[#d6b38a]/15 text-[#8b6b4a] dark:text-[#d6b38a] font-semibold"
                                  : inMonth
                                    ? "text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10"
                                    : "text-slate-300 dark:text-slate-600"
                            }`}
                          >
                            <span className="relative">
                              {d.getDate()}
                              {evCount > 0 && (
                                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-amber-500" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ============ SIDEBAR ============ */}
        <div className="xl:w-[340px] shrink-0 space-y-4">
          <div className="glass-card rounded-3xl overflow-hidden">
            {/* Sidebar header */}
            <div className="px-5 py-4 border-b border-black/5 dark:border-white/10 bg-white/50 dark:bg-white/5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-widest text-[#8b6b4a]">
                    {parseLocalDate(selectedDate).toLocaleDateString(undefined, { weekday: "long" })}
                  </div>
                  <div className="text-sm font-bold mt-0.5">
                    {parseLocalDate(selectedDate).toLocaleDateString(undefined, {
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingEvent(null);
                    setModalOpen(true);
                  }}
                  className="btn-espresso inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-full"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>

            {/* Event list */}
            <div className="p-4 max-h-[520px] overflow-y-auto">
              {!hasSidebarEvents ? (
                <div className="text-center py-10">
                  <div className="w-12 h-12 rounded-2xl bg-black/5 dark:bg-white/10 flex items-center justify-center mx-auto mb-3">
                    <CalendarDays className="w-5 h-5 text-slate-400" />
                  </div>
                  <p className="text-xs text-slate-400">No events on this day.</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Click <span className="font-semibold">Add</span> to create a task.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {sidebarEvents.map((ev) => {
                    const done = ev.status === "completed" || ev.status === "done";
                    return (
                      <li
                        key={ev.id}
                        className="rounded-2xl border border-black/8 dark:border-white/10 bg-white/60 dark:bg-white/5 p-3.5 hover:bg-white/90 dark:hover:bg-white/8 transition-colors"
                      >
                        <div className="flex items-start gap-3">
                          {ev.source === "calendar" ? (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(ev)}
                              className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center border transition-all shrink-0 ${
                                done
                                  ? "bg-emerald-500 text-white border-emerald-500"
                                  : "border-slate-300 dark:border-white/25 hover:border-[#8b6b4a]"
                              }`}
                              aria-label={done ? "Mark as pending" : "Mark as completed"}
                            >
                              {done ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                            </button>
                          ) : (
                            <span
                              className={`mt-1 w-2 h-2 rounded-full shrink-0 ${TYPE_DOT[ev.source]}`}
                            />
                          )}

                          <div className="flex-1 min-w-0">
                            <div
                              className={`text-sm font-medium leading-snug ${
                                done ? "line-through text-slate-400" : "text-slate-800 dark:text-slate-100"
                              }`}
                            >
                              {ev.title}
                            </div>
                            {ev.description && (
                              <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                                {ev.description}
                              </div>
                            )}
                            <div className="flex items-center gap-2 mt-1.5">
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                                  ev.status === "completed" || ev.status === "done"
                                    ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/30 dark:text-emerald-400"
                                    : ev.status === "overdue"
                                      ? "bg-rose-500/10 text-rose-700 border-rose-500/30 dark:text-rose-400"
                                      : "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-400"
                                }`}
                              >
                                {STATUS_LABEL[ev.status] || ev.status}
                              </span>
                              <span className="text-[10px] text-slate-400 capitalize">{ev.source}</span>
                            </div>
                          </div>

                          {ev.source === "calendar" && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingEvent(ev);
                                  setModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#8b6b4a] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                                title="Edit"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteEvent(ev)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingEvent(null);
        }}
        title={editingEvent ? "Edit Task" : "Add Task"}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveEvent} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Title *</label>
            <input
              name="title"
              defaultValue={editingEvent?.title || ""}
              placeholder="e.g. Send invoice follow-up"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 focus:outline-none focus:ring-2 focus:ring-[#8b6b4a]/40"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Description</label>
            <textarea
              name="description"
              defaultValue={editingEvent?.description || ""}
              rows={2}
              placeholder="Optional details..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 focus:outline-none focus:ring-2 focus:ring-[#8b6b4a]/40"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Type</label>
              <select
                name="type"
                defaultValue={editingEvent?.type || "task"}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 focus:outline-none"
              >
                <option value="task">Task</option>
                <option value="meeting">Meeting</option>
                <option value="custom">Custom</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Date *</label>
              <input
                name="startDate"
                type="date"
                defaultValue={
                  editingEvent?.startDate
                    ? toDateKey(editingEvent.startDate)
                    : selectedDate
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-black/10 dark:border-white/15 bg-white/75 dark:bg-white/5 focus:outline-none"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 text-sm font-semibold btn-espresso rounded-full disabled:opacity-60"
          >
            {saving ? "Saving..." : editingEvent ? "Update Task" : "Create Task"}
          </button>
        </form>
      </Modal>
    </div>
  );
}

export default function CalendarPage() {
  return (
    <AppShell title="Calendar">
      {({ business }) => <CalendarInner business={business} />}
    </AppShell>
  );
}
