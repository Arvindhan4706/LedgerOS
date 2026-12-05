"use client";

import React, { useEffect, useState } from "react";
import { Send } from "lucide-react";
import { ClientShell } from "@/components/ClientShell";

function ClientMessagesInner() {
  const [messages, setMessages] = useState<Array<{ id: string; senderRole: string; body: string; createdAt: string }>>([]);
  const [body, setBody] = useState("");

  const load = async () => {
    const res = await fetch("/api/messages");
    if (res.ok) setMessages((await res.json()).messages || []);
  };

  useEffect(() => {
    load();
  }, []);

  const sendMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    });
    setBody("");
    load();
  };

  return (
    <div className="glass-card rounded-3xl p-5 flex flex-col h-[70vh]">
      <div className="flex-1 overflow-y-auto space-y-3 mb-4">
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-slate-400">
            Start a private conversation with your freelancer.
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`p-3 rounded-xl text-xs max-w-md ${
                m.senderRole === "client"
                  ? "ml-auto bg-[#24211e] dark:bg-[#f2ece4] dark:text-[#1c1917] text-white"
                  : "mr-auto bg-slate-100 dark:bg-[#232234]"
              }`}
            >
              <div>{m.body}</div>
              <div className="text-[10px] opacity-70 mt-1">
                {new Date(m.createdAt).toLocaleString()}
              </div>
            </div>
          ))
        )}
      </div>
      <form onSubmit={sendMsg} className="flex gap-2">
        <input
          type="text"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write a message..."
          className="flex-1 px-3.5 py-2 text-xs rounded-lg border border-black/10 dark:border-white/15"
        />
        <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold btn-espresso rounded-full">
          <Send className="w-3.5 h-3.5" /> Send
        </button>
      </form>
    </div>
  );
}

export default function ClientMessagesPage() {
  return <ClientShell title="Messages">{() => <ClientMessagesInner />}</ClientShell>;
}
