"use client";

import { useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";

type Recipient = { name: string; email: string; phone: string; approved: boolean };

function personalize(message: string, recipient: Recipient) {
  return message
    .replaceAll("{{name}}", recipient.name)
    .replaceAll("{{email}}", recipient.email)
    .replaceAll("{{phone}}", recipient.phone);
}

export default function BroadcastsPage() {
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [message, setMessage] = useState("Hi {{name}},\n\nYour message goes here.");
  const [subject, setSubject] = useState("A message from our team");
  const [approved, setApproved] = useState(false);
  const [fileName, setFileName] = useState("");

  const preview = useMemo(() => recipients.slice(0, 3), [recipients]);

  const importFile = async (file: File) => {
    const text = await file.text();
    const rows = text.split(/\r?\n/).filter(Boolean).map((row) => row.split(",").map((v) => v.trim().replace(/^"|"$/g, "")));
    const header = rows.shift()?.map((v) => v.toLowerCase()) || [];
    const find = (names: string[], fallback: number) => { const i = header.findIndex((v) => names.includes(v)); return i >= 0 ? i : fallback; };
    const ni = find(["name", "client name", "full name"], 0);
    const ei = find(["email", "email address", "mail"], 1);
    const pi = find(["phone", "phone number", "mobile", "whatsapp"], 2);
    setRecipients(rows.map((r) => ({ name: r[ni] || "", email: r[ei] || "", phone: r[pi] || "", approved: false })).filter((r) => r.name || r.email || r.phone));
    setFileName(file.name);
    setApproved(false);
  };

  return <AppShell title="Client Broadcasts">{() => (
    <div className="max-w-5xl space-y-6">
      <div>
        <p className="text-xs uppercase tracking-widest text-[#8b6b4a] font-semibold">WhatsApp + Email</p>
        <h1 className="text-2xl font-bold mt-1">Prepare a client message</h1>
        <p className="text-sm text-[#5c554e] mt-1">Import recipients, review the exact personalized content, then approve before sending.</p>
      </div>
      <div className="grid lg:grid-cols-[0.8fr_1.2fr] gap-5">
        <section className="glass-card rounded-3xl p-5 space-y-4">
          <h2 className="font-semibold">1. Import recipients</h2>
          <p className="text-xs text-[#5c554e]">CSV columns: name, email, phone. Excel/API import can be connected later.</p>
          <label className="block rounded-2xl border border-dashed border-[#c9b9a8] p-5 text-center cursor-pointer hover:bg-white/50">
            <span className="text-sm font-medium">{fileName || "Choose a CSV file"}</span>
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
          </label>
          <div className="text-sm"><span className="font-semibold">{recipients.length}</span> recipients loaded</div>
          {recipients.length > 0 && <div className="max-h-48 overflow-auto space-y-2">{recipients.map((r, i) => <div key={i} className="text-xs flex justify-between gap-2"><span className="truncate">{r.name}</span><span className="text-[#8b6b4a] truncate">{r.email || r.phone}</span></div>)}</div>}
        </section>
        <section className="glass-card rounded-3xl p-5 space-y-4">
          <h2 className="font-semibold">2. Write the content</h2>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Email subject" className="w-full rounded-xl border border-black/10 bg-white/60 px-3 py-2 text-sm" />
          <textarea value={message} onChange={(e) => { setMessage(e.target.value); setApproved(false); }} rows={8} className="w-full rounded-xl border border-black/10 bg-white/60 px-3 py-2 text-sm" />
          <p className="text-xs text-[#8b6b4a]">Personalization: <code>{"{{name}}"}</code>, <code>{"{{email}}"}</code>, <code>{"{{phone}}"}</code></p>
        </section>
      </div>
      <section className="glass-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between"><div><h2 className="font-semibold">3. Review and approve</h2><p className="text-xs text-[#5c554e] mt-1">No message is sent from this screen yet. Delivery adapters can be connected when you add API credentials.</p></div><span className={`text-xs px-3 py-1 rounded-full ${approved ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{approved ? "Approved" : "Awaiting approval"}</span></div>
        {preview.length === 0 ? <div className="text-sm text-[#5c554e] py-8 text-center">Import a CSV to see personalized previews.</div> : <div className="grid md:grid-cols-3 gap-3">{preview.map((r, i) => <div key={i} className="rounded-2xl bg-white/60 p-4"><div className="text-xs font-semibold">{r.name || "Unnamed client"}</div><div className="text-[11px] text-[#8b6b4a] mt-1">{r.email || "No email"} · {r.phone || "No phone"}</div><p className="text-xs whitespace-pre-wrap mt-3">{personalize(message, r)}</p></div>)}</div>}
        <button disabled={!recipients.length} onClick={() => setApproved(true)} className="rounded-full bg-[#24211e] text-white px-5 py-2.5 text-sm font-semibold disabled:opacity-40">Approve this batch</button>
      </section>
    </div>
  )}</AppShell>;
}
