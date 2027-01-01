"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  FolderKanban,
  ListChecks,
  MessageSquare,
  FileCheck2,
  FileText,
  CreditCard,
  Bell,
  User,
  LogOut,
  Menu,
  X,
} from "lucide-react";

const CLIENT_NAV = [
  { href: "/client", label: "Overview", icon: LayoutDashboard },
  { href: "/client/projects", label: "My Projects", icon: FolderKanban },
  { href: "/client/tasks", label: "My Tasks", icon: ListChecks },
  { href: "/client/messages", label: "Messages", icon: MessageSquare },
  { href: "/client/estimates", label: "Estimates", icon: FileCheck2 },
  { href: "/client/invoices", label: "Invoices", icon: FileText },
  { href: "/client/payments", label: "Payments", icon: CreditCard },
  { href: "/client/notifications", label: "Notifications", icon: Bell },
  { href: "/client/profile", label: "Profile", icon: User },
];

export interface ClientPortalPayload {
  user: { id: string; email: string; fullName: string };
  client: Record<string, string>;
  freelancer: { name: string; email: string | null; phone: string | null; brandColor: string };
  projects: Array<Record<string, unknown>>;
  invoices: Array<Record<string, string>>;
  estimates: Array<Record<string, string>>;
  payments: Array<Record<string, string>>;
  notifications: Array<Record<string, string>>;
}

export function ClientShell({
  title,
  children,
}: {
  title: string;
  children: (data: ClientPortalPayload, reload: () => Promise<void>) => React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [data, setData] = useState<ClientPortalPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  const load = async () => {
    try {
      const res = await fetch("/api/client-portal", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (res.status === 403) {
        router.push("/app");
        return;
      }
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    const interval = setInterval(refreshIfVisible, 15_000);
    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, []);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="glass-pill px-5 py-3 rounded-full inline-flex items-center gap-3 text-xs font-medium text-[#5c554e] dark:text-[#b7afa6] shadow-sm">
          <span className="w-4 h-4 rounded-full border-2 border-[#8b6b4a]/30 border-t-[#8b6b4a] animate-spin" />
          Loading Client Portal...
        </div>
      </div>
    );
  }

  const navContent = (
    <div className="flex flex-col justify-between h-full">
      <div className="space-y-5">
        <div className="px-2">
          <div className="text-xs font-bold uppercase tracking-wider truncate">
            {data.freelancer.name}
          </div>
          <div className="text-[11px] text-[#8b6b4a] font-semibold">Client Portal</div>
        </div>
        <nav className="space-y-1">
          {CLIENT_NAV.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/client" ? pathname === "/client" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-full text-xs font-medium transition-all ${
                  active
                    ? "bg-[#24211e] text-white dark:bg-white dark:text-[#1f1c19] shadow-sm"
                    : "text-[#5c554e] dark:text-[#b7afa6] hover:bg-white/60"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
      <div className="pt-4 border-t border-black/8 dark:border-white/10 space-y-2">
        <div className="px-2">
          <div className="text-xs font-semibold truncate">{data.user.fullName}</div>
          <div className="text-[11px] text-[#5c554e] truncate">{data.user.email}</div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-full text-xs font-medium text-[#5c554e] hover:bg-white/60"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen p-3 sm:p-5 lg:p-6">
      <div className="max-w-[1380px] mx-auto glass-panel rounded-[32px] min-h-[calc(100vh-3rem)] flex overflow-hidden">
        <aside className="hidden md:flex flex-col w-60 p-4 border-r border-white/40 dark:border-white/10 shrink-0">
          {navContent}
        </aside>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div className="w-64 glass-panel h-full p-4">
              <div className="flex justify-end mb-2">
                <button type="button" onClick={() => setMobileOpen(false)}>
                  <X className="w-5 h-5" />
                </button>
              </div>
              {navContent}
            </div>
            <div className="flex-1 bg-black/30" onClick={() => setMobileOpen(false)} />
          </div>
        )}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="px-5 lg:px-8 py-4 border-b border-white/40 dark:border-white/10 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden w-9 h-9 rounded-full glass-pill flex items-center justify-center"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-xl font-bold tracking-tight">{title}</h1>
          </header>
          <main className="flex-1 p-5 lg:p-8">{children(data, load)}</main>
        </div>
      </div>
    </div>
  );
}
