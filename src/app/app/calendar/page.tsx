"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";
import { EmptyState, StatusBadge } from "@/components/UiPrimitives";
import { formatMoney } from "@/lib/finance";

interface CalEvent {
  id: string;
  date: string;
  type: string;
  title: string;
  amount: string;
  currency: string;
  href: string;
}

function CalendarInner({ business }: { business: ActiveBusiness }) {
  const [events, setEvents] = useState<CalEvent[]>([]);

  useEffect(() => {
    fetch(`/api/reports?businessId=${business.id}`)
      .then((r) => r.json())
      .then((d) => setEvents(d.calendarEvents || []));
  }, [business.id]);

  return (
    <div className="space-y-5">
      {events.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="w-5 h-5" />}
          title="No financial calendar events"
          description="Upcoming invoice due dates, overdue alerts, and recorded payments appear here."
        />
      ) : (
        <div className="glass-card rounded-3xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/10 dark:border-white/15 bg-white/40 dark:bg-white/5 text-[11px] uppercase text-slate-500">
                <th className="py-3 px-5">Date</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Event</th>
                <th className="py-3 px-5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/10">
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-white/45 dark:hover:bg-white/5 transition-colors">
                  <td className="py-3 px-5 font-mono text-xs tabular-nums">{ev.date}</td>
                  <td className="py-3 px-4">
                    <StatusBadge
                      status={
                        ev.type === "overdue"
                          ? "overdue"
                          : ev.type === "payment"
                            ? "paid"
                            : "pending"
                      }
                    />
                  </td>
                  <td className="py-3 px-4">
                    <Link href={ev.href} className="text-[#8b6b4a] dark:text-[#d6b38a] hover:underline font-medium">
                      {ev.title}
                    </Link>
                  </td>
                  <td className="py-3 px-5 text-right font-mono-num font-semibold">
                    {formatMoney(ev.amount, ev.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function CalendarPage() {
  return (
    <AppShell title="Financial Calendar">
      {({ business }) => <CalendarInner business={business} />}
    </AppShell>
  );
}
