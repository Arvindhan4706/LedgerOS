"use client";

import React, { useState } from "react";
import { ClientShell, type ClientPortalPayload } from "@/components/ClientShell";
import { AlertBanner } from "@/components/UiPrimitives";

function ProfileForm({
  data,
  reload,
}: {
  data: ClientPortalPayload;
  reload: () => Promise<void>;
}) {
  const [fullName, setFullName] = useState(data.user.fullName);
  const [companyName, setCompanyName] = useState(data.client.companyName || "");
  const [phone, setPhone] = useState(data.client.phone || "");
  const [address, setAddress] = useState(data.client.address || "");
  const [saved, setSaved] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/client-portal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_profile",
        fullName,
        companyName,
        phone,
        address,
      }),
    });
    if (res.ok) {
      setSaved(true);
      await reload();
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="max-w-lg glass-card rounded-3xl p-6 space-y-4 text-xs"
    >
      {saved && <AlertBanner variant="success" message="Profile updated." />}
      <div>
        <label className="block font-semibold mb-1">Full Name</label>
        <input
          type="text"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
        />
      </div>
      <div>
        <label className="block font-semibold mb-1">Company Name</label>
        <input
          type="text"
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
        />
      </div>
      <div>
        <label className="block font-semibold mb-1">Phone</label>
        <input
          type="text"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
        />
      </div>
      <div>
        <label className="block font-semibold mb-1">Billing Address</label>
        <textarea
          rows={2}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15"
        />
      </div>
      <button type="submit" className="px-4 py-2 font-semibold btn-espresso rounded-full">
        Save Profile
      </button>
    </form>
  );
}

export default function ClientProfilePage() {
  return (
    <ClientShell title="My Profile">
      {(data, reload) => <ProfileForm data={data} reload={reload} />}
    </ClientShell>
  );
}
