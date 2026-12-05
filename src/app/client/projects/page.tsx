"use client";

import React from "react";
import Link from "next/link";
import { FolderKanban } from "lucide-react";
import { ClientShell } from "@/components/ClientShell";
import { EmptyState, StatusBadge } from "@/components/UiPrimitives";

export default function ClientProjectsPage() {
  return (
    <ClientShell title="My Projects">
      {(data) =>
        data.projects.length === 0 ? (
          <EmptyState
            icon={<FolderKanban className="w-5 h-5" />}
            title="No projects yet"
            description="Projects shared with you will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.projects.map((p) => (
              <Link
                key={String(p.id)}
                href={`/client/projects/${p.id}`}
                className="glass-card rounded-3xl p-5 space-y-3 hover:border-[#8b6b4a]/40"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold">{String(p.name)}</h3>
                  <StatusBadge status={String(p.status)} />
                </div>
                <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#24211e] dark:bg-[#f2ece4] dark:text-[#1c1917] rounded-full"
                    style={{ width: `${Number(p.progressPercent)}%` }}
                  />
                </div>
                <div className="text-xs text-slate-500">{Number(p.progressPercent)}% complete</div>
              </Link>
            ))}
          </div>
        )
      }
    </ClientShell>
  );
}
