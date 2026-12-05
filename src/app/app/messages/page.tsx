"use client";

import React, { useEffect, useState } from "react";
import { MessageSquare, Send } from "lucide-react";
import { AppShell, type ActiveBusiness } from "@/components/AppShell";

function OwnerMessagesInner({ business }: { business: ActiveBusiness }) {
  const [clients, setClients] = useState<Array<{ id: string; name: string; companyName: string | null }>>([]);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [messages, setMessages] = useState<Array<{ id: string; senderRole: string; body: string; createdAt: string }>>([]);
  const [body, setBody] = useState("");

  useEffect(() => {
    fetch(`/api/clients?businessId=${business.id}`)
      .then((r) => r.json())
      .then((d) => {
        const list = d.clients || [];
        setClients(list);
        if (list[0]) setSelectedClientId(list[0].id);
      });
  }, [business.id]);

  const loadMsgs = async (cId = selectedClientId) => {
    if (!cId) return;
    const res = await fetch(`/api/messages?businessId=${business.id}&clientId=${cId}`);
    if (res.ok) setMessages((await res.json()).messages || []);
  };

  useEffect(() => {
    loadMsgs();
  }, [selectedClientId]);

  const sendMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim() || !selectedClientId) return;
    await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId: selectedClientId, body }),
    });
    setBody("");
    loadMsgs();
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 h-[70vh]">
      <div className="md:col-span-4 glass-card rounded-3xl p-3 overflow-y-auto">
        <div className="text-xs font-bold uppercase text-slate-400 px-2 mb-2">Clients</div>
        {clients.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setSelectedClientId(c.id)}
            className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold ${
              selectedClientId === c.id
                ? "bg-indigo-50 dark:bg-indigo-950/50 text-[#8b6b4a] dark:text-[#d6b38a]"
                : "hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            {c.companyName || c.name}
          </button>
        ))}
      </div>

      <div className="md:col-span-8 glass-card rounded-3xl p-5 flex flex-col">
        <div className="flex-1 overflow-y-auto space-y-3 mb-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-xs text-slate-400">
              <MessageSquare className="w-6 h-6 mb-2" />
              No messages in this conversation yet.
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`p-3 rounded-xl text-xs max-w-md ${
                  m.senderRole === "owner"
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
            placeholder="Write a message to client..."
            className="flex-1 px-3.5 py-2 text-xs rounded-lg border border-black/10 dark:border-white/15"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold btn-espresso rounded-full"
          >
            <Send className="w-3.5 h-3.5" /> Send
          </button>
        </form>
      </div>
    </div>
  );
}

export default function OwnerMessagesPage() {
  return (
    <AppShell title="Client Messages">
      {({ business }) => <OwnerMessagesInner business={business} />}
    </AppShell>
  );
}
