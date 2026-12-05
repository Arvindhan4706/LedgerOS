"use client";

import React, { useState } from "react";
import { Bot, Send } from "lucide-react";
import { AppShell, type ActiveBusiness, type SessionUser } from "@/components/AppShell";
import { AlertBanner } from "@/components/UiPrimitives";

function AssistantInner({
  user,
  business,
}: {
  user: SessionUser;
  business: ActiveBusiness;
}) {
  const [aiEnabled, setAiEnabled] = useState(user.aiEnabled);
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState<Array<{ role: "user" | "assistant"; text: string }>>([]);
  const [loading, setLoading] = useState(false);

  const enableAi = async () => {
    const res = await fetch("/api/auth/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ aiEnabled: true }),
    });
    if (res.ok) setAiEnabled(true);
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    const q = prompt.trim();
    setPrompt("");
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setLoading(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId: business.id, prompt: q }),
      });
      const d = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: d.answer || d.error || "Unable to process query.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <AlertBanner
        variant="info"
        message="AI Financial Assistant answers questions strictly from your verified business database records and never alters financial data automatically."
      />

      {!aiEnabled ? (
        <div className="glass-card rounded-3xl p-6 text-center space-y-3">
          <Bot className="w-8 h-8 text-[#8b6b4a] dark:text-[#d6b38a] mx-auto" />
          <h2 className="text-sm font-bold">Enable AI Financial Assistant</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Private financial records are only analyzed by the assistant after your explicit opt-in consent. You can disable this anytime in Settings.
          </p>
          <button
            type="button"
            onClick={enableAi}
            className="px-4 py-2 text-xs font-semibold btn-espresso rounded-full"
          >
            Consent & Enable AI Assistant
          </button>
        </div>
      ) : (
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {messages.length === 0 && (
              <div className="text-xs text-slate-400 py-8 text-center">
                Ask e.g. &ldquo;Which client generated the highest revenue?&rdquo; or &ldquo;Summarize my overdue invoices.&rdquo;
              </div>
            )}
            {messages.map((m, i) => (
              <div
                key={i}
                className={`p-3 rounded-lg text-xs whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-100 ml-8"
                    : "bg-white/45 dark:bg-white/5 mr-8"
                }`}
              >
                {m.text}
              </div>
            ))}
          </div>
          <form onSubmit={handleAsk} className="flex gap-2">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask a question about your finances..."
              className="flex-1 px-3.5 py-2 text-xs rounded-lg border border-black/10 dark:border-white/15"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold btn-espresso rounded-full disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" /> Ask
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export default function AssistantPage() {
  return (
    <AppShell title="AI Financial Assistant">
      {({ user, business }) => <AssistantInner user={user} business={business} />}
    </AppShell>
  );
}
