"use client";

import React from "react";
import Link from "next/link";
import { ClientShell } from "@/components/ClientShell";

export default function ClientNotificationsPage() {
  return (
    <ClientShell title="Notifications">
      {(data) => (
        <div className="glass-card rounded-3xl p-5 space-y-3">
          {data.notifications.length === 0 ? (
            <p className="text-xs text-slate-400">No notifications yet.</p>
          ) : (
            <ul className="space-y-2.5 text-xs">
              {data.notifications.map((n) => (
                <li key={n.id} className="p-3 rounded-lg bg-white/45 dark:bg-white/5">
                  <div className="font-semibold">{n.title}</div>
                  <div className="text-slate-500 mt-0.5">{n.message}</div>
                  {n.linkUrl && (
                    <Link href={n.linkUrl} className="inline-block mt-1 text-[#8b6b4a] dark:text-[#d6b38a] font-semibold">
                      Open →
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </ClientShell>
  );
}
