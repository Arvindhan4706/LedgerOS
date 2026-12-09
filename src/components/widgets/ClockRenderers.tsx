"use client";

import React, { useState } from "react";
import { Plus, X } from "lucide-react";
import {
  formatClockParts,
  getCityTimeInfo,
  toBinaryTime,
  toWordClockText,
  type WidgetConfig,
} from "@/lib/clock-widgets";

export function ClockRenderer({
  widget,
  now,
  onUpdateWidget,
}: {
  widget: WidgetConfig;
  now: Date;
  onUpdateWidget?: (next: WidgetConfig) => void;
}) {
  const parts = formatClockParts(now, {
    hourFormat: widget.hourFormat,
    showSeconds: widget.showSeconds,
    timeZone: widget.timeZone,
  });

  const fontClass =
    widget.fontStyle === "mono"
      ? "font-mono"
      : widget.fontStyle === "serif"
      ? "font-editorial"
      : "font-sans";

  const dateFooter = (widget.showWeekday || widget.showDate) && (
    <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
      {widget.showWeekday && <span>{parts.weekdayText}</span>}
      {widget.showWeekday && widget.showDate && <span> · </span>}
      {widget.showDate && <span>{parts.dateText}</span>}
    </div>
  );

  if (widget.kind === "analog") {
    const secs = now.getSeconds();
    const mins = now.getMinutes();
    const hrs = (now.getHours() % 12) + mins / 60;
    const secDeg = secs * 6;
    const minDeg = mins * 6 + secs * 0.1;
    const hrDeg = hrs * 30;

    return (
      <div className="flex flex-col items-center justify-center py-2">
        <svg viewBox="0 0 120 120" className="w-32 h-32">
          <circle
            cx="60"
            cy="60"
            r="54"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            className="text-slate-300 dark:text-slate-700"
          />
          {Array.from({ length: 12 }).map((_, i) => (
            <line
              key={i}
              x1="60"
              y1="10"
              x2="60"
              y2="15"
              stroke="currentColor"
              strokeWidth="2"
              transform={`rotate(${i * 30} 60 60)`}
              className="text-slate-400"
            />
          ))}
          <line
            x1="60"
            y1="60"
            x2="60"
            y2="30"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinecap="round"
            transform={`rotate(${hrDeg} 60 60)`}
          />
          <line
            x1="60"
            y1="60"
            x2="60"
            y2="20"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            transform={`rotate(${minDeg} 60 60)`}
          />
          {widget.showSeconds && (
            <line
              x1="60"
              y1="66"
              x2="60"
              y2="16"
              stroke={widget.accentColor || "#8b6b4a"}
              strokeWidth="1.5"
              strokeLinecap="round"
              transform={`rotate(${secDeg} 60 60)`}
            />
          )}
          <circle cx="60" cy="60" r="3" fill={widget.accentColor || "#8b6b4a"} />
        </svg>
        {dateFooter}
      </div>
    );
  }

  if (widget.kind === "digital") {
    return (
      <div className="py-3">
        <div className={`text-3xl sm:text-4xl font-bold tracking-tight ${fontClass}`}>
          {parts.hours}:{parts.minutes}
          {widget.showSeconds && <span className="opacity-70">:{parts.seconds}</span>}
          {parts.period && <span className="text-sm font-semibold ml-1.5 opacity-75">{parts.period}</span>}
        </div>
        {dateFooter}
      </div>
    );
  }

  if (widget.kind === "flip") {
    const panels = [parts.hours, parts.minutes, ...(widget.showSeconds ? [parts.seconds] : [])];
    return (
      <div className="py-2">
        <div className="flex items-center gap-2">
          {panels.map((val, idx) => (
            <div
              key={idx}
              className={`px-3 py-2 rounded-xl bg-slate-900 text-white dark:bg-slate-800 text-2xl font-bold tracking-wider shadow-inner ${fontClass} ${
                widget.animate ? "transition-transform duration-300" : ""
              }`}
            >
              {val}
            </div>
          ))}
          {parts.period && <span className="text-xs font-bold text-slate-500">{parts.period}</span>}
        </div>
        {dateFooter}
      </div>
    );
  }

  if (widget.kind === "word") {
    return (
      <div className="py-3">
        <p className="text-lg sm:text-xl font-semibold tracking-wide leading-snug">
          {toWordClockText(now)}
        </p>
        {dateFooter}
      </div>
    );
  }

  if (widget.kind === "led") {
    return (
      <div className="py-3 px-4 rounded-2xl bg-slate-950 text-emerald-400 border border-emerald-500/20">
        <div
          className={`text-3xl font-mono font-bold tracking-widest ${
            widget.animate ? "drop-shadow-[0_0_8px_rgba(16,185,129,0.6)]" : ""
          }`}
          style={{ color: widget.accentColor === "#8b6b4a" ? "#34d399" : widget.accentColor }}
        >
          {parts.hours}:{parts.minutes}
          {widget.showSeconds && `:${parts.seconds}`}
          {parts.period && <span className="text-xs ml-2">{parts.period}</span>}
        </div>
        {dateFooter}
      </div>
    );
  }

  if (widget.kind === "binary") {
    const bin = toBinaryTime(now);
    const rows = [
      { label: "H", bits: bin.hours },
      { label: "M", bits: bin.minutes },
      ...(widget.showSeconds ? [{ label: "S", bits: bin.seconds }] : []),
    ];
    return (
      <div className="py-2 space-y-2">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center gap-2">
            <span className="w-4 text-[11px] font-mono font-bold text-slate-500">{r.label}</span>
            <div className="flex gap-1.5">
              {r.bits.map((on, i) => (
                <span
                  key={i}
                  className={`w-4 h-4 rounded-full border ${
                    on
                      ? "bg-[#8b6b4a] border-[#8b6b4a]"
                      : "bg-transparent border-slate-300 dark:border-slate-700"
                  }`}
                />
              ))}
            </div>
          </div>
        ))}
        <p className="text-[10px] text-slate-400">Binary: {parts.hours}:{parts.minutes}</p>
      </div>
    );
  }

  if (widget.kind === "circular") {
    const secPct = (now.getSeconds() / 60) * 100;
    const minPct = (now.getMinutes() / 60) * 100;
    const hrPct = ((now.getHours() % 12) / 12) * 100;
    const ring = (pct: number, r: number, color: string) => {
      const c = 2 * Math.PI * r;
      const offset = c - (pct / 100) * c;
      return (
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform="rotate(-90 60 60)"
        />
      );
    };

    return (
      <div className="flex items-center gap-4 py-1">
        <svg viewBox="0 0 120 120" className="w-24 h-24 shrink-0">
          {ring(hrPct, 46, "#8b6b4a")}
          {ring(minPct, 36, "#0ea5e9")}
          {widget.showSeconds && ring(secPct, 26, "#10b981")}
        </svg>
        <div>
          <div className={`text-xl font-bold ${fontClass}`}>
            {parts.hours}:{parts.minutes}
            {parts.period && <span className="text-xs ml-1">{parts.period}</span>}
          </div>
          {dateFooter}
        </div>
      </div>
    );
  }

  // World Clock
  return <WorldClockBody widget={widget} now={now} onUpdateWidget={onUpdateWidget} />;
}

function WorldClockBody({
  widget,
  now,
  onUpdateWidget,
}: {
  widget: WidgetConfig;
  now: Date;
  onUpdateWidget?: (next: WidgetConfig) => void;
}) {
  const [newCity, setNewCity] = useState("");
  const [newTz, setNewTz] = useState("Europe/Paris");
  const cities = widget.cities || [];

  return (
    <div className="space-y-2 py-1">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {cities.map((c, idx) => {
          const info = getCityTimeInfo(now, c.timeZone);
          return (
            <div
              key={`${c.timeZone}-${idx}`}
              className="flex items-center justify-between px-2.5 py-1.5 rounded-xl border border-black/10 dark:border-white/10 text-xs"
            >
              <div>
                <div className="font-semibold">{c.label}</div>
                <div className="text-[10px] text-slate-500">{info.offset}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold">{info.time}</span>
                {onUpdateWidget && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateWidget({
                        ...widget,
                        cities: cities.filter((_, i) => i !== idx),
                      })
                    }
                    aria-label={`Remove ${c.label}`}
                    className="text-slate-400 hover:text-rose-500"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {onUpdateWidget && (
        <div className="flex gap-1.5 pt-1">
          <input
            type="text"
            value={newCity}
            onChange={(e) => setNewCity(e.target.value)}
            placeholder="City label"
            className="flex-1 px-2 py-1 text-[11px] rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
          />
          <select
            value={newTz}
            onChange={(e) => setNewTz(e.target.value)}
            className="px-2 py-1 text-[11px] rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
          >
            <option value="America/Los_Angeles">Los Angeles</option>
            <option value="America/New_York">New York</option>
            <option value="Europe/London">London</option>
            <option value="Europe/Paris">Paris</option>
            <option value="Asia/Dubai">Dubai</option>
            <option value="Asia/Kolkata">Mumbai</option>
            <option value="Asia/Singapore">Singapore</option>
            <option value="Asia/Tokyo">Tokyo</option>
            <option value="Australia/Sydney">Sydney</option>
          </select>
          <button
            type="button"
            onClick={() => {
              const label = newCity.trim() || newTz.split("/")[1]?.replace("_", " ") || newTz;
              onUpdateWidget({ ...widget, cities: [...cities, { label, timeZone: newTz }] });
              setNewCity("");
            }}
            className="px-2 py-1 text-[11px] rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 inline-flex items-center gap-0.5"
          >
            <Plus className="w-3 h-3" /> Add
          </button>
        </div>
      )}
    </div>
  );
}
