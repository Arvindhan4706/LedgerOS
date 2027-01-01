"use client";

import React, { useEffect, useState } from "react";
import { Bell, Mail } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { StatusBadge } from "@/components/UiPrimitives";
import { LoadingPill } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast-provider";
import { getCached, setCached } from "@/lib/client-cache";

type NotifRow = { id: string; title: string; message: string; isRead: boolean; createdAt: string };
type EmailRow = { id: string; toEmail: string; subject: string; status: string; createdAt: string };

function NotificationsInner({ business }: { business: ActiveBusiness }) {
  const { toast } = useToast();
  const cacheKey = `notifications:${business.id}`;
  const cached = getCached<{ notifications: NotifRow[]; emailLogs: EmailRow[] }>(cacheKey);
  const [notifs, setNotifs] = useState<NotifRow[]>(() => cached?.notifications ?? []);
  const [emails, setEmails] = useState<EmailRow[]>(() => cached?.emailLogs ?? []);
  const [loading, setLoading] = useState(() => cached === undefined);

  const load = async () => {
    try {
      const res = await fetch(`/api/notifications?businessId=${business.id}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        const nList = d.notifications || [];
        const eList = d.emailLogs || [];
        setNotifs(nList);
        setEmails(eList);
        setCached(cacheKey, { notifications: nList, emailLogs: eList });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [business.id]);

  const markAllRead = async () => {
    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    if (res.ok) {
      try {
        window.sessionStorage.setItem("ledgeros_unread_cache", JSON.stringify({ at: Date.now(), count: 0 }));
      } catch {
        // ignore storage errors
      }
      toast({ variant: "success", title: "All notifications marked read" });
      load();
    }
  };

  if (loading && notifs.length === 0 && emails.length === 0) {
    return <LoadingPill label="Loading notifications..." />;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="glass-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#8b6b4a] dark:text-[#d6b38a]" /> In-App Notifications
          </h2>
          {notifs.length > 0 && (
            <button type="button" onClick={markAllRead} className="text-xs text-[#8b6b4a] dark:text-[#d6b38a] font-semibold">
              Mark all read
            </button>
          )}
        </div>
        {notifs.length === 0 ? (
          <p className="text-xs text-slate-400">No notifications yet.</p>
        ) : (
          <ul className="space-y-2.5 text-xs">
            {notifs.map((n) => (
              <li key={n.id} className="p-3 rounded-lg bg-white/45 dark:bg-white/5">
                <div className="font-semibold">{n.title}</div>
                <div className="text-slate-500 mt-0.5">{n.message}</div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="glass-card rounded-3xl p-5 space-y-4">
        <h2 className="text-sm font-bold flex items-center gap-2">
          <Mail className="w-4 h-4 text-[#8b6b4a] dark:text-[#d6b38a]" /> Email Delivery Logs
        </h2>
        {emails.length === 0 ? (
          <p className="text-xs text-slate-400">No emails sent or queued yet.</p>
        ) : (
          <ul className="space-y-2.5 text-xs">
            {emails.map((e) => (
              <li key={e.id} className="flex items-center justify-between p-2.5 rounded-lg border border-black/5 dark:border-white/10">
                <div>
                  <div className="font-semibold">{e.subject}</div>
                  <div className="text-slate-500">{e.toEmail}</div>
                </div>
                <StatusBadge status={e.status} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <AppShell title="Notifications & Email Logs">
      {({ business }) => <NotificationsInner business={business} />}
    </AppShell>
  );
}
