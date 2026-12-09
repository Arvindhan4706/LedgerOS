"use client";

import React, { useEffect, useState } from "react";
import { Play, Pause, RotateCcw, Flag, CheckCircle2 } from "lucide-react";
import type { WidgetConfig, WorkSessionRecord } from "@/lib/clock-widgets";

function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function TimeManagementRenderer({
  widget,
  businessId,
  onNotify,
}: {
  widget: WidgetConfig;
  businessId: string;
  onNotify: (msg: string) => void;
}) {
  if (widget.kind === "stopwatch") return <StopwatchWidget />;
  if (widget.kind === "countdown") return <CountdownWidget onNotify={onNotify} />;
  if (widget.kind === "pomodoro") return <PomodoroWidget onNotify={onNotify} />;
  return <WorkSessionWidget businessId={businessId} onNotify={onNotify} />;
}

function StopwatchWidget() {
  const [running, setRunning] = useState(false);
  const [accumulatedMs, setAccumulatedMs] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [laps, setLaps] = useState<number[]>([]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);

  const elapsed = accumulatedMs + (running && startedAt ? nowMs - startedAt : 0);

  return (
    <div className="space-y-2.5 py-1">
      <div className="text-3xl font-mono font-bold tracking-tight">{formatMs(elapsed)}</div>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => {
            if (running) {
              setAccumulatedMs((prev) => prev + (startedAt ? Date.now() - startedAt : 0));
              setRunning(false);
              setStartedAt(null);
            } else {
              const t = Date.now();
              setStartedAt(t);
              setNowMs(t);
              setRunning(true);
            }
          }}
          className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 inline-flex items-center gap-1"
        >
          {running ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          {running ? "Pause" : accumulatedMs > 0 ? "Resume" : "Start"}
        </button>
        <button
          type="button"
          onClick={() => setLaps((prev) => [elapsed, ...prev].slice(0, 5))}
          disabled={elapsed === 0}
          className="px-2.5 py-1 text-xs rounded-lg border border-black/10 dark:border-white/15 inline-flex items-center gap-1 disabled:opacity-40"
        >
          <Flag className="w-3 h-3" /> Lap
        </button>
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            setAccumulatedMs(0);
            setStartedAt(null);
            setLaps([]);
          }}
          className="px-2.5 py-1 text-xs rounded-lg border border-black/10 dark:border-white/15 inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
      </div>
      {laps.length > 0 && (
        <div className="text-[11px] font-mono text-slate-500 space-y-0.5 max-h-20 overflow-y-auto">
          {laps.map((l, i) => (
            <div key={i}>Lap {laps.length - i}: {formatMs(l)}</div>
          ))}
        </div>
      )}
    </div>
  );
}

function CountdownWidget({ onNotify }: { onNotify: (msg: string) => void }) {
  const [minutesInput, setMinutesInput] = useState(5);
  const [remainingMs, setRemainingMs] = useState(5 * 60 * 1000);
  const [running, setRunning] = useState(false);
  const [endAt, setEndAt] = useState<number | null>(null);

  useEffect(() => {
    if (!running || !endAt) return;
    const id = setInterval(() => {
      const left = Math.max(0, endAt - Date.now());
      setRemainingMs(left);
      if (left === 0) {
        setRunning(false);
        setEndAt(null);
        onNotify("Countdown timer completed!");
      }
    }, 250);
    return () => clearInterval(id);
  }, [running, endAt, onNotify]);

  return (
    <div className="space-y-2.5 py-1">
      <div className="text-3xl font-mono font-bold tracking-tight">{formatMs(remainingMs)}</div>
      <div className="flex flex-wrap items-center gap-1.5">
        <input
          type="number"
          min={1}
          max={1440}
          value={minutesInput}
          onChange={(e) => {
            const m = Math.max(1, Number(e.target.value) || 1);
            setMinutesInput(m);
            if (!running) setRemainingMs(m * 60 * 1000);
          }}
          aria-label="Countdown minutes"
          className="w-16 px-2 py-1 text-xs rounded-lg border border-black/10 dark:border-white/15 bg-transparent font-mono"
        />
        <span className="text-[11px] text-slate-500">min</span>
        <button
          type="button"
          onClick={() => {
            if (running) {
              if (endAt) setRemainingMs(Math.max(0, endAt - Date.now()));
              setRunning(false);
              setEndAt(null);
            } else {
              const base = remainingMs > 0 ? remainingMs : minutesInput * 60 * 1000;
              setEndAt(Date.now() + base);
              setRunning(true);
            }
          }}
          className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 inline-flex items-center gap-1"
        >
          {running ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          {running ? "Pause" : "Start"}
        </button>
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            setEndAt(null);
            setRemainingMs(minutesInput * 60 * 1000);
          }}
          className="px-2.5 py-1 text-xs rounded-lg border border-black/10 dark:border-white/15 inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
      </div>
    </div>
  );
}

function PomodoroWidget({ onNotify }: { onNotify: (msg: string) => void }) {
  const [mode, setMode] = useState<"work" | "short_break" | "long_break">("work");
  const [completed, setCompleted] = useState(0);
  const [running, setRunning] = useState(false);
  const durations = { work: 25 * 60 * 1000, short_break: 5 * 60 * 1000, long_break: 15 * 60 * 1000 };
  const [remainingMs, setRemainingMs] = useState(durations.work);
  const [endAt, setEndAt] = useState<number | null>(null);

  useEffect(() => {
    if (!running || !endAt) return;
    const id = setInterval(() => {
      const left = Math.max(0, endAt - Date.now());
      setRemainingMs(left);
      if (left === 0) {
        setRunning(false);
        setEndAt(null);
        if (mode === "work") {
          setCompleted((c) => c + 1);
          onNotify("Pomodoro work session complete! Time for a break.");
        } else {
          onNotify("Break complete! Ready for the next work session.");
        }
      }
    }, 250);
    return () => clearInterval(id);
  }, [running, endAt, mode, onNotify]);

  const switchMode = (next: "work" | "short_break" | "long_break") => {
    setRunning(false);
    setEndAt(null);
    setMode(next);
    setRemainingMs(durations[next]);
  };

  return (
    <div className="space-y-2.5 py-1">
      <div className="flex gap-1 text-[11px]">
        {(
          [
            ["work", "Work 25m"],
            ["short_break", "Short 5m"],
            ["long_break", "Long 15m"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => switchMode(k)}
            className={`px-2 py-0.5 rounded-md font-medium ${
              mode === k
                ? "bg-[#8b6b4a] text-white"
                : "border border-black/10 dark:border-white/15 text-slate-500"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="text-3xl font-mono font-bold tracking-tight">{formatMs(remainingMs)}</div>
      <div className="flex items-center justify-between">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (running) {
                if (endAt) setRemainingMs(Math.max(0, endAt - Date.now()));
                setRunning(false);
                setEndAt(null);
              } else {
                setEndAt(Date.now() + remainingMs);
                setRunning(true);
              }
            }}
            className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 inline-flex items-center gap-1"
          >
            {running ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {running ? "Pause" : "Start"}
          </button>
          <button
            type="button"
            onClick={() => switchMode(mode)}
            className="px-2.5 py-1 text-xs rounded-lg border border-black/10 dark:border-white/15 inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
        </div>
        <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> {completed} done
        </span>
      </div>
    </div>
  );
}

function WorkSessionWidget({
  businessId,
  onNotify,
}: {
  businessId: string;
  onNotify: (msg: string) => void;
}) {
  const storageKey = `ledgeros_work_sessions_${businessId}`;
  const [sessions, setSessions] = useState<WorkSessionRecord[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as WorkSessionRecord[]) : [];
    } catch {
      return [];
    }
  });
  const [projectName, setProjectName] = useState("");
  const [activeStart, setActiveStart] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!activeStart) return;
    const id = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, [activeStart]);

  const saveSessions = (next: WorkSessionRecord[]) => {
    setSessions(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayTotalMs =
    sessions
      .filter((s) => s.startedAt >= todayStart.getTime())
      .reduce((acc, s) => acc + s.durationMs, 0) +
    (activeStart ? Math.max(0, nowMs - activeStart) : 0);

  return (
    <div className="space-y-2.5 py-1">
      <div className="flex items-baseline justify-between">
        <div className="text-2xl font-mono font-bold">
          {activeStart ? formatMs(nowMs - activeStart) : "00:00:00"}
        </div>
        <div className="text-[11px] text-slate-500">
          Today: <span className="font-mono font-semibold">{formatMs(todayTotalMs)}</span>
        </div>
      </div>

      <div className="flex gap-1.5">
        <input
          type="text"
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          placeholder="Project / task label"
          className="flex-1 px-2.5 py-1 text-xs rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
        />
        <button
          type="button"
          onClick={() => {
            if (activeStart) {
              const endedAt = Date.now();
              const record: WorkSessionRecord = {
                id: `${endedAt}`,
                projectName: projectName.trim() || "General Work",
                startedAt: activeStart,
                endedAt,
                durationMs: Math.max(1000, endedAt - activeStart),
              };
              saveSessions([record, ...sessions].slice(0, 20));
              setActiveStart(null);
              onNotify(`Work session saved (${formatMs(record.durationMs)})`);
            } else {
              const t = Date.now();
              setActiveStart(t);
              setNowMs(t);
            }
          }}
          className={`px-3 py-1 text-xs font-semibold rounded-lg ${
            activeStart
              ? "bg-rose-600 text-white"
              : "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
          }`}
        >
          {activeStart ? "Stop" : "Start"}
        </button>
      </div>

      {sessions.length > 0 && (
        <div className="text-[11px] text-slate-500 space-y-1 max-h-20 overflow-y-auto pt-1">
          {sessions.slice(0, 3).map((s) => (
            <div key={s.id} className="flex justify-between">
              <span className="truncate max-w-[140px]">{s.projectName}</span>
              <span className="font-mono">{formatMs(s.durationMs)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
