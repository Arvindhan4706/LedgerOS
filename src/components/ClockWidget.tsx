"use client";

import React, { useEffect, useState } from "react";
import { Clock, LayoutGrid, Monitor, Watch } from "lucide-react";

export type ClockDesign = "analog" | "smartwatch" | "digital" | "flip";

const DESIGNS: { id: ClockDesign; label: string; icon: React.ReactNode }[] = [
  { id: "analog", label: "Analog", icon: <Clock className="w-3.5 h-3.5" /> },
  { id: "smartwatch", label: "Smartwatch", icon: <Watch className="w-3.5 h-3.5" /> },
  { id: "digital", label: "Digital", icon: <Monitor className="w-3.5 h-3.5" /> },
  { id: "flip", label: "Flip", icon: <LayoutGrid className="w-3.5 h-3.5" /> },
];

const STORAGE_KEY = "ledgeros.clockDesign";

const pad = (n: number) => String(n).padStart(2, "0");

function isDesign(v: unknown): v is ClockDesign {
  return v === "analog" || v === "smartwatch" || v === "digital" || v === "flip";
}

/* ------------------------------------------------------------------ */
/* Analog                                                              */
/* ------------------------------------------------------------------ */

function AnalogFace({ now }: { now: Date }) {
  const s = now.getSeconds();
  const m = now.getMinutes() + s / 60;
  const h = (now.getHours() % 12) + m / 60;

  return (
    <svg viewBox="0 0 200 200" className="w-40 h-40 sm:w-44 sm:h-44" aria-hidden="true">
      <circle
        cx="100"
        cy="100"
        r="95"
        strokeWidth="2"
        className="fill-white/75 dark:fill-[#24211e] stroke-black/10 dark:stroke-white/15"
      />
      {/* Minute ticks */}
      {Array.from({ length: 60 }, (_, i) => i * 6).map((a) => (
        <line
          key={a}
          x1="100"
          y1="13"
          x2="100"
          y2={a % 30 === 0 ? 25 : 19}
          transform={`rotate(${a} 100 100)`}
          strokeWidth={a % 30 === 0 ? 3 : 1.2}
          strokeLinecap="round"
          className={
            a % 30 === 0
              ? "stroke-[#24211e] dark:stroke-[#f5f2ed]"
              : "stroke-black/30 dark:stroke-white/30"
          }
        />
      ))}

      {/* Hour hand */}
      <line
        x1="100"
        y1="100"
        x2="100"
        y2="55"
        transform={`rotate(${h * 30} 100 100)`}
        strokeWidth="6"
        strokeLinecap="round"
        className="stroke-[#1f1c19] dark:stroke-[#f5f2ed]"
      />
      {/* Minute hand */}
      <line
        x1="100"
        y1="100"
        x2="100"
        y2="34"
        transform={`rotate(${m * 6} 100 100)`}
        strokeWidth="4"
        strokeLinecap="round"
        className="stroke-[#1f1c19] dark:stroke-[#f5f2ed]"
      />
      {/* Second hand */}
      <line
        x1="100"
        y1="114"
        x2="100"
        y2="28"
        transform={`rotate(${s * 6} 100 100)`}
        strokeWidth="1.5"
        strokeLinecap="round"
        className="stroke-[#8b6b4a]"
      />
      <circle cx="100" cy="100" r="5" className="fill-[#8b6b4a]" />
      <circle cx="100" cy="100" r="2" className="fill-white dark:fill-[#1f1c19]" />

      <text
        x="100"
        y="142"
        textAnchor="middle"
        fontSize="8.5"
        letterSpacing="2.5"
        fontFamily="var(--font-mono), monospace"
        className="fill-[#5c554e] dark:fill-[#b7afa6]"
      >
        LEDGEROS
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Smartwatch                                                          */
/* ------------------------------------------------------------------ */

function SmartwatchFace({ now }: { now: Date }) {
  const s = now.getSeconds();
  const hh12 = now.getHours() % 12 || 12;
  const weekday = now.toLocaleDateString(undefined, { weekday: "short" }).toUpperCase();
  const dateStr = now.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const dayPct = ((now.getHours() * 3600 + now.getMinutes() * 60 + s) / 86400) * 100;

  return (
    <div className="relative flex flex-col items-center select-none">
      {/* Top strap */}
      <div className="w-16 h-6 rounded-t-2xl bg-[#24211e] dark:bg-[#3a3530] border border-b-0 border-black/20" />

      {/* Watch body */}
      <div className="relative w-36 h-44 rounded-[30px] bg-[#24211e] p-2 shadow-[0_12px_32px_rgba(15,13,11,0.35)]">
        {/* Crown */}
        <div className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-1.5 h-9 rounded-r-full bg-[#8b6b4a]" />

        {/* Screen */}
        <div className="w-full h-full rounded-[22px] bg-[#161412] border border-white/10 px-3 py-2.5 flex flex-col justify-between text-white">
          <div className="flex items-center justify-between text-[9px] font-semibold tracking-wider text-white/55">
            <span>{weekday}</span>
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              LIVE
            </span>
          </div>

          <div className="text-center -mt-1">
            <div className="text-[2rem] leading-none font-mono-num font-bold tracking-tight">
              {pad(hh12)}:{pad(now.getMinutes())}
              <span className="text-xs align-top ml-1 text-white/55">
                {now.getHours() >= 12 ? "PM" : "AM"}
              </span>
            </div>
            <div className="text-[10px] text-white/55 mt-1.5 tracking-wide">{dateStr}</div>
          </div>

          <div>
            <div className="flex justify-between text-[8px] font-semibold tracking-wider text-white/45 mb-1">
              <span>DAY</span>
              <span>{Math.round(dayPct)}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#8b6b4a] to-[#d6b38a]"
                style={{ width: `${dayPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom strap */}
      <div className="w-16 h-6 rounded-b-2xl bg-[#24211e] dark:bg-[#3a3530] border border-t-0 border-black/20" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Digital                                                             */
/* ------------------------------------------------------------------ */

function DigitalFace({ now }: { now: Date }) {
  const hh12 = now.getHours() % 12 || 12;
  const colonOn = now.getSeconds() % 2 === 0;

  return (
    <div className="glass-dark rounded-3xl px-8 py-6 min-w-[260px] text-center border border-white/10">
      <div className="text-[10px] uppercase tracking-[0.3em] text-white/50 font-semibold">
        Local Time
      </div>
      <div className="mt-2.5 text-5xl leading-none font-mono-num font-bold tracking-tight text-white">
        {pad(hh12)}
        <span className={`mx-0.5 text-[#d6b38a] ${colonOn ? "opacity-100" : "opacity-25"}`}>
          :
        </span>
        {pad(now.getMinutes())}
      </div>
      <div className="mt-3 flex items-center justify-center gap-3 text-[11px] font-semibold text-white/65">
        <span className="font-mono-num">{pad(now.getSeconds())} sec</span>
        <span className="w-1 h-1 rounded-full bg-white/30" />
        <span>{now.getHours() >= 12 ? "PM" : "AM"}</span>
      </div>
      <div className="mt-3.5 pt-3 border-t border-white/10 text-[11px] text-white/55">
        {now.toLocaleDateString(undefined, {
          weekday: "long",
          month: "long",
          day: "numeric",
          year: "numeric",
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Flip                                                                */
/* ------------------------------------------------------------------ */

function FlipDigit({ char, small = false }: { char: string; small?: boolean }) {
  return (
    <div
      className={`relative rounded-lg bg-[#24211e] overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_4px_12px_rgba(15,13,11,0.3)] ${
        small ? "w-8 h-10" : "w-11 h-16 sm:w-12 sm:h-[4.5rem]"
      }`}
    >
      <div className="absolute inset-x-0 top-0 h-1/2 bg-white/[0.06]" />
      <div
        className={`absolute inset-0 flex items-center justify-center font-mono-num font-bold text-[#f5f2ed] ${
          small ? "text-xl" : "text-3xl sm:text-4xl"
        }`}
      >
        {char}
      </div>
      <div className="absolute inset-x-0 top-1/2 h-px bg-black/50 shadow-[0_1px_0_rgba(255,255,255,0.06)]" />
    </div>
  );
}

function FlipFace({ now }: { now: Date }) {
  const hh12 = pad(now.getHours() % 12 || 12);
  const mm = pad(now.getMinutes());
  const ss = pad(now.getSeconds());

  return (
    <div className="flex flex-col items-center gap-2.5 select-none">
      <div className="flex items-center gap-1.5">
        <FlipDigit char={hh12.charAt(0)} />
        <FlipDigit char={hh12.charAt(1)} />
        <div className="flex flex-col gap-2 px-0.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#8b6b4a]" />
          <span className="w-1.5 h-1.5 rounded-full bg-[#8b6b4a]" />
        </div>
        <FlipDigit char={mm.charAt(0)} />
        <FlipDigit char={mm.charAt(1)} />
      </div>
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5">
          <FlipDigit char={ss.charAt(0)} small />
          <FlipDigit char={ss.charAt(1)} small />
        </div>
        <span className="text-[10px] font-semibold tracking-[0.2em] text-[#5c554e] dark:text-[#b7afa6]">
          SEC
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Widget                                                              */
/* ------------------------------------------------------------------ */

function tzOffsetLabel(d: Date): string {
  const mins = -d.getTimezoneOffset();
  const sign = mins >= 0 ? "+" : "-";
  const abs = Math.abs(mins);
  return `UTC${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

export function ClockWidget() {
  const [design, setDesign] = useState<ClockDesign>("analog");
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (isDesign(saved)) setDesign(saved);
    } catch {
      /* storage unavailable — keep default */
    }
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const choose = (d: ClockDesign) => {
    setDesign(d);
    try {
      window.localStorage.setItem(STORAGE_KEY, d);
    } catch {
      /* storage unavailable */
    }
  };

  const hh12 = now ? now.getHours() % 12 || 12 : 12;
  const dayPct = now
    ? ((now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()) / 86400) * 100
    : 0;

  return (
    <section className="glass-card rounded-3xl p-5 sm:p-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="font-editorial text-xl font-medium text-[#1f1c19] dark:text-[#f5f2ed]">
            Time
          </h3>
          <p className="text-[11px] text-[#5c554e] dark:text-[#b7afa6]">
            Your local date, time &amp; timezone
          </p>
        </div>
        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#8b6b4a]/15 text-[#8b6b4a] dark:text-[#d6b38a]">
          {now ? now.toLocaleDateString(undefined, { weekday: "long" }) : "\u00A0"}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-6 lg:gap-8">
        {/* Clock art */}
        <div className="min-h-[224px] flex items-center justify-center shrink-0">
          {!now ? (
            <div className="w-40 h-40 rounded-full bg-black/5 dark:bg-white/10 animate-pulse" />
          ) : design === "analog" ? (
            <AnalogFace now={now} />
          ) : design === "smartwatch" ? (
            <SmartwatchFace now={now} />
          ) : design === "digital" ? (
            <DigitalFace now={now} />
          ) : (
            <FlipFace now={now} />
          )}
        </div>

        {/* Time details */}
        <div className="flex-1 min-w-[220px] space-y-3.5">
          <div className="flex items-baseline gap-2">
            <span className="text-4xl sm:text-5xl font-mono-num font-bold tracking-tight text-[#1f1c19] dark:text-[#f5f2ed]">
              {now ? `${pad(hh12)}:${pad(now.getMinutes())}` : "--:--"}
            </span>
            <span className="text-lg font-mono-num font-semibold text-[#8b6b4a] dark:text-[#d6b38a]">
              {now ? pad(now.getSeconds()) : "--"}
            </span>
            <span className="text-sm font-semibold text-[#5c554e] dark:text-[#b7afa6]">
              {now ? (now.getHours() >= 12 ? "PM" : "AM") : ""}
            </span>
          </div>

          <div className="text-sm font-medium text-[#1f1c19] dark:text-[#f5f2ed]">
            {now
              ? now.toLocaleDateString(undefined, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })
              : "\u00A0"}
          </div>

          <div className="text-[11px] text-[#5c554e] dark:text-[#b7afa6] font-mono">
            {now
              ? `${now.toLocaleTimeString(undefined, { hour12: false })} · ${
                  Intl.DateTimeFormat().resolvedOptions().timeZone
                } · ${tzOffsetLabel(now)}`
              : "\u00A0"}
          </div>

          <div>
            <div className="flex justify-between text-[10px] font-semibold uppercase tracking-wider text-[#5c554e] dark:text-[#b7afa6] mb-1.5">
              <span>Day progress</span>
              <span className="font-mono-num">{Math.round(dayPct)}%</span>
            </div>
            <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#8b6b4a] to-[#d6b38a] transition-[width] duration-500"
                style={{ width: `${dayPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Design switcher */}
        <div className="flex lg:flex-col gap-1.5 p-1.5 rounded-2xl glass-pill self-stretch lg:self-start">
          <span className="hidden lg:block px-2.5 pt-1 pb-0.5 text-[9px] font-bold uppercase tracking-[0.18em] text-[#8b6b4a] dark:text-[#d6b38a]">
            Style
          </span>
          {DESIGNS.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => choose(d.id)}
              aria-pressed={design === d.id}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                design === d.id
                  ? "bg-[#24211e] text-white dark:bg-white dark:text-[#1f1c19] shadow-sm"
                  : "text-[#5c554e] dark:text-[#b7afa6] hover:bg-white/70 dark:hover:bg-white/10"
              }`}
            >
              {d.icon}
              {d.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export default ClockWidget;
