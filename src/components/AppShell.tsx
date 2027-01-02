"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  FolderKanban,
  Users,
  FileText,
  FileCheck2,
  CreditCard,
  Wallet,
  PiggyBank,
  TrendingUp,
  Package,
  CalendarDays,
  BarChart3,
  MessageSquare,
  Bell,
  Bot,
  Settings,
  Search,
  Menu,
  X,
  ArrowRight,
  LogOut,
  Sun,
  Moon,
  LayoutTemplate,
  Repeat,
  ArrowUpRight,
  Download,
  Share2,
  Sparkles,
  Send,
} from "lucide-react";
import { Modal } from "./UiPrimitives";
import { clearAllCache } from "@/lib/client-cache";

export interface ActiveBusiness {
  id: string;
  name: string;
  ownerName: string | null;
  defaultCurrency: string | null;
  brandColor: string;
  taxLabel: string | null;
  defaultTaxRate: string | null;
  taxRegistrationNumber: string | null;
  invoicePrefix: string | null;
  invoiceNumberFormat: string | null;
  defaultPaymentTermsDays: number | null;
  defaultPaymentInstructions: string | null;
  defaultInvoiceFooter: string | null;
  email: string | null;
}

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
  themePreference: string;
  aiEnabled: boolean;
  onboardingCompletedAt: string | null;
}

const TOP_PILL_NAV = [
  { href: "/app", label: "Overview" },
  { href: "/app/projects", label: "Projects" },
  { href: "/app/clients", label: "Clients" },
  { href: "/app/invoices", label: "Invoices" },
  { href: "/app/reports", label: "Reports" },
];

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { href: "/app", label: "Overview", icon: LayoutDashboard },
      { href: "/app/projects", label: "Projects", icon: FolderKanban },
      { href: "/app/clients", label: "Clients", icon: Users },
      { href: "/app/messages", label: "Messages", icon: MessageSquare },
      { href: "/app/calendar", label: "Calendar", icon: CalendarDays },
    ],
  },
  {
    label: "Billing & Money",
    items: [
      { href: "/app/invoices", label: "Invoices", icon: FileText },
      { href: "/app/estimates", label: "Estimates", icon: FileCheck2 },
      { href: "/app/payments", label: "Payments", icon: CreditCard },
      { href: "/app/income", label: "Income", icon: TrendingUp },
      { href: "/app/expenses", label: "Expenses", icon: Wallet },
      { href: "/app/personal", label: "Earnings & Spend", icon: PiggyBank },
      { href: "/app/products", label: "Products", icon: Package },
      { href: "/app/reports", label: "Reports", icon: BarChart3 },
    ],
  },
  {
    label: "Tools",
    items: [
      { href: "/app/templates", label: "Templates", icon: LayoutTemplate },
      { href: "/app/recurring", label: "Recurring", icon: Repeat },
      { href: "/app/notifications", label: "Alerts", icon: Bell },
      { href: "/app/summary", label: "Summary Analyzer", icon: Sparkles },
      { href: "/app/assistant", label: "AI Assistant", icon: Bot },
      { href: "/app/broadcasts", label: "Client Broadcasts", icon: Send },
      { href: "/app/settings", label: "Settings", icon: Settings },
    ],
  },
];

export function AppShell({
  children,
  title,
  actions,
}: {
  children: (ctx: { user: SessionUser; business: ActiveBusiness }) => React.ReactNode;
  title?: string;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [activeBusiness, setActiveBusiness] = useState<ActiveBusiness | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<
    Array<{ type: string; id: string; title: string; subtitle: string | null; href: string }>
  >([]);
  const [dark, setDark] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadSession = async () => {
    try {
      const cacheKey = "ledgeros:auth-context";
      const cached = typeof window !== "undefined" ? window.sessionStorage.getItem(cacheKey) : null;
      const cachedPayload = cached ? JSON.parse(cached) as { at: number; data: any } : null;
      const data = cachedPayload && Date.now() - cachedPayload.at < 60_000
        ? cachedPayload.data
        : await fetch("/api/auth/me").then(async (res) => {
            if (!res.ok) throw new Error("unauthorized");
            const fresh = await res.json();
            window.sessionStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), data: fresh }));
            return fresh;
          });
      if (data.user?.role === "client") {
        router.push("/client");
        return;
      }
      setUser(data.user);
      setActiveBusiness(data.activeBusiness || null);
      try {
        const cachedNotifRaw = sessionStorage.getItem("ledgeros_unread_cache");
        const cachedNotif = cachedNotifRaw ? (JSON.parse(cachedNotifRaw) as { at: number; count: number }) : null;
        if (cachedNotif && Date.now() - cachedNotif.at < 60_000) {
          setUnreadCount(cachedNotif.count);
        } else {
          fetch("/api/notifications")
            .then((r) => (r.ok ? r.json() : null))
            .then((n) => {
              if (n?.notifications) {
                const count = n.notifications.filter((x: { isRead: boolean }) => !x.isRead).length;
                setUnreadCount(count);
                sessionStorage.setItem("ledgeros_unread_cache", JSON.stringify({ at: Date.now(), count }));
              }
            })
            .catch(() => {});
        }
      } catch {
        // ignore storage errors
      }
      if (!data.activeBusiness) {
        router.push("/onboarding");
        return;
      }
      if (data.user?.themePreference === "dark") {
        document.documentElement.classList.add("dark");
        setDark(true);
      }
    } catch {
      if (typeof window !== "undefined") window.sessionStorage.removeItem("ledgeros:auth-context");
      router.push("/login");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSession();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!searchOpen || !activeBusiness || !searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      const res = await fetch(
        `/api/search?businessId=${activeBusiness.id}&q=${encodeURIComponent(searchQuery)}`
      );
      if (res.ok) {
        const d = await res.json();
        setSearchResults(d.results || []);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery, searchOpen, activeBusiness]);

  const toggleTheme = async () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    await fetch("/api/auth/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ themePreference: next ? "dark" : "light" }),
    });
  };

  const handleLogout = async () => {
    clearAllCache();
    try {
      window.sessionStorage.removeItem("ledgeros:auth-context");
      window.sessionStorage.removeItem("ledgeros_unread_cache");
    } catch {
      // ignore storage errors
    }
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  if (loading || !user || !activeBusiness) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="glass-pill px-5 py-2.5 rounded-full text-xs font-medium text-[#5c554e] animate-pulse">
          Loading LedgerOS...
        </div>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full">
      <div className="space-y-5">
        <div className="flex items-center gap-2.5 px-2">
          <div className="w-9 h-9 rounded-full bg-[#24211e] text-white dark:bg-white dark:text-[#1f1c19] font-bold text-xs flex items-center justify-center shrink-0">
            {activeBusiness.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-wider uppercase text-[#1f1c19] dark:text-white truncate">
              {activeBusiness.name}
            </div>
            <div className="text-[11px] text-[#8b6b4a] font-medium truncate">
              Owner Workspace
            </div>
          </div>
        </div>

        <nav className="space-y-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-widest text-[#8b6b4a]">
                {group.label}
              </div>
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/app" ? pathname === "/app" : pathname.startsWith(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center gap-3 px-3.5 py-2.5 rounded-full text-sm font-medium transition-all ${
                          active
                            ? "bg-[#24211e] text-white dark:bg-white dark:text-[#1f1c19] shadow-sm"
                            : "text-[#5c554e] dark:text-[#b7afa6] hover:bg-white/60 dark:hover:bg-white/10"
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="pt-4 mt-4 space-y-3">
        <div className="glass-dark rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Client Portal Active
            </div>
            <Link
              href="/app/clients"
              title="Manage client portal access"
              className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <p className="text-xs text-white/70 leading-relaxed">
            Clients can view statements &amp; pay invoices online.
          </p>
          <Link
            href="/app/clients"
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-full bg-white text-[#1f1c19] text-xs font-semibold hover:bg-white/90 transition-colors"
          >
            <Share2 className="w-3 h-3" /> Share Link
          </Link>
        </div>

        <div className="pt-2 border-t border-black/8 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between px-2">
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">{user.fullName}</div>
              <div className="text-xs text-[#5c554e] dark:text-[#b7afa6] truncate">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              title="Toggle theme"
              className="w-8 h-8 rounded-full glass-pill flex items-center justify-center"
            >
              {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-full text-sm font-medium text-[#5c554e] dark:text-[#b7afa6] hover:bg-white/60 dark:hover:bg-white/10"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen p-3 sm:p-5 lg:p-6">
      <div className="max-w-[1460px] mx-auto glass-panel rounded-[32px] min-h-[calc(100vh-3rem)] flex overflow-hidden">
        {/* Desktop Floating Glass Sidebar */}
        <aside className="hidden md:flex flex-col w-72 p-5 border-r border-white/40 dark:border-white/10 shrink-0">
          {sidebarContent}
        </aside>

        {/* Mobile Glass Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div className="w-64 glass-panel h-full p-4 overflow-y-auto">
              <div className="flex justify-end mb-2">
                <button type="button" onClick={() => setMobileOpen(false)} className="p-1.5">
                  <X className="w-5 h-5" />
                </button>
              </div>
              {sidebarContent}
            </div>
            <div className="flex-1 bg-black/30 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          </div>
        )}

        {/* Main Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Floating Glass Top Pill Header */}
          <header className="px-5 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/40 dark:border-white/10">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="md:hidden w-9 h-9 rounded-full glass-pill flex items-center justify-center"
              >
                <Menu className="w-4 h-4" />
              </button>
              {title ? <h1 className="text-xl font-bold tracking-tight">{title}</h1> : null}
            </div>

            {/* Center Floating Pill Nav (matching reference) */}
            <nav className="hidden xl:flex items-center gap-1 glass-pill rounded-full p-1">
              {TOP_PILL_NAV.map((item) => {
                const active =
                  item.href === "/app" ? pathname === "/app" : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                      active
                        ? "bg-[#24211e] text-white dark:bg-white dark:text-[#1f1c19]"
                        : "text-[#5c554e] dark:text-[#b7afa6] hover:text-[#1f1c19]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Right Search Pill + Circular Alerts/Messages + Export & Espresso CTA Pill */}
            <div className="flex items-center gap-2">
              {actions}
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                title="Search (Cmd+K)"
                className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-full glass-pill text-xs text-[#5c554e] dark:text-[#b7afa6] hover:text-[#1f1c19] dark:hover:text-white transition-colors"
              >
                <Search className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Search...</span>
                <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-black/5 dark:bg-white/10">⌘K</kbd>
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                title="Search"
                className="sm:hidden w-9 h-9 rounded-full glass-pill flex items-center justify-center text-[#24211e] dark:text-white"
              >
                <Search className="w-4 h-4" />
              </button>
              <Link
                href="/app/messages"
                title="Messages"
                className="w-9 h-9 rounded-full glass-pill flex items-center justify-center text-[#24211e] dark:text-white hover:bg-white/80 dark:hover:bg-white/15 transition-colors"
              >
                <MessageSquare className="w-4 h-4" />
              </Link>
              <Link
                href="/app/notifications"
                title="Notifications"
                className="relative w-9 h-9 rounded-full glass-pill flex items-center justify-center text-[#24211e] dark:text-white hover:bg-white/80 dark:hover:bg-white/15 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </Link>
              <a
                href={`/api/reports/export?businessId=${activeBusiness.id}`}
                className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full glass-pill text-xs font-semibold text-[#24211e] dark:text-white hover:bg-white/80 dark:hover:bg-white/15 transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> Export Report
              </a>
              <Link
                href="/app/invoices/new"
                className="btn-espresso inline-flex items-center gap-2 pl-4 pr-1.5 py-1.5 rounded-full text-xs font-semibold shadow-sm"
              >
                <span>New Invoice</span>
                <span className="w-6 h-6 rounded-full bg-white text-[#24211e] dark:bg-[#24211e] dark:text-white flex items-center justify-center">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            </div>
          </header>

          <main className="flex-1 p-5 lg:p-8">
            {children({ user, business: activeBusiness })}
          </main>
        </div>
      </div>

      <Modal open={searchOpen} onClose={() => setSearchOpen(false)} title="Search Workspace" maxWidth="max-w-xl">
        <div className="space-y-3">
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search invoices, clients, estimates, expenses..."
            className="w-full px-4 py-2.5 text-sm rounded-2xl border border-black/10 dark:border-white/15 bg-white/70 dark:bg-white/5 focus:outline-none"
          />
          {searchResults.length === 0 ? (
            <div className="text-xs text-[#5c554e] py-6 text-center">
              {searchQuery.trim() ? "No matching records found." : "Type to search."}
            </div>
          ) : (
            <ul className="divide-y divide-black/5 dark:divide-white/10">
              {searchResults.map((r) => (
                <li key={`${r.type}-${r.id}`}>
                  <Link
                    href={r.href}
                    onClick={() => setSearchOpen(false)}
                    className="flex items-center justify-between py-2.5 px-3 rounded-xl hover:bg-white/60 dark:hover:bg-white/10"
                  >
                    <div>
                      <div className="text-sm font-medium">{r.title}</div>
                      {r.subtitle && <div className="text-xs text-[#5c554e]">{r.subtitle}</div>}
                    </div>
                    <span className="text-[10px] uppercase font-semibold px-2.5 py-0.5 rounded-full bg-black/5 dark:bg-white/10">
                      {r.type}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>
    </div>
  );
}
