"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowLeft,
  ArrowUpRight,
  Home,
  LayoutGrid,
  FileText,
  Users,
  MessageSquare,
  Search,
  Play,
  Eye,
} from "lucide-react";

const WORKFLOW_SLIDES = [
  {
    eyebrow: "FEATURED WORKFLOW",
    title: "Automated Billing & Client Portal",
    description: "Recurring retainers, one-click invoice PDFs, and real-time client payment tracking.",
    href: "/login",
  },
  {
    eyebrow: "ISOLATED ACCESS",
    title: "Strict Two-Role Client Portal",
    description: "Clients only see their own projects, estimates, invoices, and messages.",
    href: "/login",
  },
  {
    eyebrow: "REAL-TIME LEDGER",
    title: "Zero-Placeholder Financial Reports",
    description: "Every chart, KPI, and CSV export is computed directly from your live database.",
    href: "/login",
  },
];

export default function HomePage() {
  const [slideIdx, setSlideIdx] = useState(0);
  const currentSlide = WORKFLOW_SLIDES[slideIdx] ?? WORKFLOW_SLIDES[0]!;

  return (
    <div className="min-h-screen p-3 sm:p-6 lg:p-8 flex items-center justify-center">
      <div className="w-full max-w-[1360px] glass-panel rounded-[34px] p-5 sm:p-8 relative overflow-hidden">
        {/* Subtle warm architectural glow */}
        <div className="pointer-events-none absolute -top-24 -right-24 w-[480px] h-[480px] rounded-full bg-[#c8b6a0]/35 blur-3xl" />

        {/* Top Floating Glass Header */}
        <header className="relative z-10 flex flex-wrap items-center justify-between gap-4 mb-10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#24211e] text-white font-bold text-xs flex items-center justify-center">
              LO
            </div>
            <span className="text-xs font-bold tracking-[0.22em] uppercase text-[#1f1c19] dark:text-white">
              LedgerOS
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-1 glass-pill rounded-full p-1.5">
            <Link href="/" className="px-4 py-1.5 rounded-full bg-[#24211e] text-white text-xs font-semibold">
              Overview
            </Link>
            <Link href="/login" className="px-4 py-1.5 rounded-full text-xs font-medium text-[#5c554e] hover:text-[#1f1c19]">
              Invoicing
            </Link>
            <Link href="/login" className="px-4 py-1.5 rounded-full text-xs font-medium text-[#5c554e] hover:text-[#1f1c19]">
              Client Portal
            </Link>
            <Link href="/login" className="px-4 py-1.5 rounded-full text-xs font-medium text-[#5c554e] hover:text-[#1f1c19]">
              Analytics
            </Link>
            <Link href="/legal/privacy" className="px-4 py-1.5 rounded-full text-xs font-medium text-[#5c554e] hover:text-[#1f1c19]">
              Security
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="w-10 h-10 rounded-full glass-pill flex items-center justify-center text-[#1f1c19] dark:text-white"
              aria-label="Search"
            >
              <Search className="w-4 h-4" />
            </Link>
            <Link
              href="/login"
              className="btn-espresso inline-flex items-center gap-2.5 pl-5 pr-1.5 py-1.5 rounded-full text-xs font-semibold shadow-md"
            >
              <span>Open Workspace</span>
              <span className="w-7 h-7 rounded-full bg-white text-[#24211e] flex items-center justify-center">
                <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          </div>
        </header>

        {/* Hero Body + Left Floating Icon Dock */}
        <div className="relative z-10 flex gap-6 lg:gap-10 items-stretch">
          {/* Left Vertical Floating Icon Dock */}
          <aside className="hidden lg:flex flex-col items-center justify-between glass-pill rounded-full py-3 px-2 shrink-0">
            <div className="flex flex-col items-center gap-2.5">
              <Link
                href="/"
                className="w-9 h-9 rounded-full bg-[#24211e] text-white flex items-center justify-center"
                title="Home"
              >
                <Home className="w-4 h-4" />
              </Link>
              <Link
                href="/login"
                className="w-9 h-9 rounded-full hover:bg-white/70 text-[#5c554e] flex items-center justify-center transition-colors"
                title="Dashboard"
              >
                <LayoutGrid className="w-4 h-4" />
              </Link>
              <Link
                href="/login"
                className="w-9 h-9 rounded-full hover:bg-white/70 text-[#5c554e] flex items-center justify-center transition-colors"
                title="Invoices"
              >
                <FileText className="w-4 h-4" />
              </Link>
              <Link
                href="/login"
                className="w-9 h-9 rounded-full hover:bg-white/70 text-[#5c554e] flex items-center justify-center transition-colors"
                title="Clients"
              >
                <Users className="w-4 h-4" />
              </Link>
              <Link
                href="/login"
                className="w-9 h-9 rounded-full hover:bg-white/70 text-[#5c554e] flex items-center justify-center transition-colors"
                title="Messages"
              >
                <MessageSquare className="w-4 h-4" />
              </Link>
            </div>
            <div className="flex flex-col items-center gap-2.5 pt-4">
              <div className="w-8 h-8 rounded-full bg-[#8b6b4a] text-white text-[11px] font-bold flex items-center justify-center">
                A
              </div>
              <Link
                href="/login"
                className="w-8 h-8 rounded-full bg-white/75 text-[#24211e] flex items-center justify-center"
                title="Quick Preview"
              >
                <Eye className="w-3.5 h-3.5" />
              </Link>
            </div>
          </aside>

          {/* Main Asymmetric 2-Column Hero */}
          <div className="flex-1 space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#8b6b4a]">
                  Invoicing &nbsp;—&nbsp; Analytics &nbsp;—&nbsp; Client Portal
                </p>
                <h1 className="font-editorial text-5xl sm:text-6xl leading-[1.04] font-medium tracking-tight text-[#1f1c19] dark:text-white">
                  Finances That{" "}
                  <span className="italic text-[#8b6b4a] dark:text-[#d6b38a]">Inspire</span>
                </h1>
                <p className="text-sm sm:text-base text-[#5c554e] dark:text-[#b7afa6] max-w-lg leading-relaxed">
                  A private financial operating system crafted for independent studios. Unify automated
                  invoicing, real-time cashflow, and white-glove client billing in one calm workspace.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="/login"
                    className="btn-espresso inline-flex items-center gap-2 px-6 py-3 rounded-full text-xs font-semibold shadow-sm"
                  >
                    Enter Workspace <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    href="/login"
                    className="glass-pill inline-flex items-center gap-2 px-5 py-3 rounded-full text-xs font-semibold text-[#1f1c19] dark:text-white hover:bg-white/80 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" /> Live Preview
                  </Link>
                </div>
              </div>

              {/* Right Floating Glassmorphic Workspace Preview Collage */}
              <div className="lg:col-span-6 glass-card rounded-[28px] p-5 space-y-4">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.18em] text-[#8b6b4a] font-semibold">
                  <span>Workspace Preview</span>
                  <span>Live Ledger Architecture</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="glass-dark rounded-2xl p-4 flex flex-col justify-between gap-4">
                    <div className="flex items-center justify-between text-[11px] text-white/70">
                      <span>OVERALL REVENUE</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200">
                        Live DB
                      </span>
                    </div>
                    <div>
                      <div className="text-xl font-bold font-editorial text-white">Real-Time Totals</div>
                      <p className="text-[11px] text-white/65 mt-1">
                        Computed directly from PostgreSQL &amp; Decimal.js
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-white/75 pt-2 border-t border-white/10">
                      <span>Paid / Pending / Overdue</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white/65 dark:bg-white/5 border border-black/8 dark:border-white/10 p-4 flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Cashflow Velocity</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#8b6b4a]" />
                    </div>
                    <div className="flex items-end justify-between gap-2 h-20 pt-2">
                      <div className="flex-1 h-10 rounded-full bg-[#24211e] dark:bg-white" />
                      <div className="flex-1 h-16 rounded-full bg-[#24211e] dark:bg-white" />
                      <div className="flex-1 h-14 rounded-full bg-[#24211e] dark:bg-white" />
                      <div className="flex-1 h-12 rounded-full striped-bar border border-black/15 dark:border-white/25" />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[#5c554e] dark:text-[#b7afa6]">
                      <span>Solid: Realized</span>
                      <span>Striped: Expenses</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-white/70 dark:bg-white/5 border border-black/8 dark:border-white/10 px-4 py-3 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#1f1c19] dark:text-white">
                    Owner &amp; Client Portal Isolation
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-[11px] font-semibold">
                    Verified
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom 3-Column Bento Strip */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              {/* Featured Workflow Carousel */}
              <div className="md:col-span-4 glass-card rounded-3xl p-5 flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-[0.2em] font-semibold text-[#8b6b4a]">
                    {currentSlide.eyebrow}
                  </span>
                  <div className="flex items-center gap-1">
                    {WORKFLOW_SLIDES.map((s, idx) => (
                      <button
                        key={s.title}
                        type="button"
                        aria-label={`Slide ${idx + 1}`}
                        onClick={() => setSlideIdx(idx)}
                        className={`h-1.5 rounded-full transition-all ${
                          idx === slideIdx ? "w-4 bg-[#24211e] dark:bg-white" : "w-1.5 bg-black/20 dark:bg-white/25"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <h2 className="font-editorial text-lg font-medium text-[#1f1c19] dark:text-white">
                    {currentSlide.title}
                  </h2>
                  <p className="text-xs text-[#5c554e] dark:text-[#b7afa6] mt-1 leading-relaxed">
                    {currentSlide.description}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <Link
                    href={currentSlide.href}
                    className="text-xs font-semibold text-[#8b6b4a] dark:text-[#d6b38a] hover:underline"
                  >
                    Explore →
                  </Link>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setSlideIdx((prev) => (prev - 1 + WORKFLOW_SLIDES.length) % WORKFLOW_SLIDES.length)
                      }
                      aria-label="Previous workflow"
                      className="w-8 h-8 rounded-full glass-pill flex items-center justify-center"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSlideIdx((prev) => (prev + 1) % WORKFLOW_SLIDES.length)}
                      aria-label="Next workflow"
                      className="w-8 h-8 rounded-full btn-espresso flex items-center justify-center"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Center Frosted Metrics Strip */}
              <div className="md:col-span-5 glass-card rounded-3xl p-5 grid grid-cols-3 gap-4 items-center">
                <div className="space-y-1">
                  <div className="text-xl font-bold font-editorial text-[#1f1c19] dark:text-white">100%</div>
                  <div className="text-[11px] text-[#5c554e] dark:text-[#b7afa6]">Real-Time Ledger</div>
                </div>
                <div className="space-y-1 border-l border-black/10 dark:border-white/10 pl-4">
                  <div className="text-xl font-bold font-editorial text-[#1f1c19] dark:text-white">2-Role</div>
                  <div className="text-[11px] text-[#5c554e] dark:text-[#b7afa6]">Client Isolation</div>
                </div>
                <div className="space-y-1 border-l border-black/10 dark:border-white/10 pl-4">
                  <div className="text-xl font-bold font-editorial text-[#1f1c19] dark:text-white">Instant</div>
                  <div className="text-[11px] text-[#5c554e] dark:text-[#b7afa6]">PDF &amp; Portal</div>
                </div>
              </div>

              {/* Right Dark Glass CTA Card */}
              <Link
                href="/login"
                className="md:col-span-3 glass-dark rounded-3xl p-5 flex flex-col justify-between gap-4 hover:scale-[1.01] transition-transform"
              >
                <div className="flex justify-end">
                  <span className="w-9 h-9 rounded-full bg-white text-[#24211e] flex items-center justify-center">
                    <ArrowUpRight className="w-4 h-4" />
                  </span>
                </div>
                <div>
                  <div className="font-editorial text-xl font-medium text-white">
                    Bring Your Practice Into Focus
                  </div>
                  <p className="text-[11px] text-white/70 mt-1">
                    Sign in to your private owner workspace or client portal.
                  </p>
                </div>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
