import React from "react";

export function LoadingPill({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="min-h-[36vh] flex items-center justify-center">
      <div className="glass-pill px-5 py-3 rounded-full inline-flex items-center gap-3 text-xs font-medium text-[#5c554e] dark:text-[#b7afa6] shadow-sm">
        <span className="w-4 h-4 rounded-full border-2 border-[#8b6b4a]/30 border-t-[#8b6b4a] animate-spin shrink-0" />
        <span>{label}</span>
      </div>
    </div>
  );
}
