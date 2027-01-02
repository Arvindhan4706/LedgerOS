"use client";

import React, { useState } from "react";
import { ClientShell, type ClientPortalPayload } from "@/components/ClientShell";
import { AlertBanner } from "@/components/UiPrimitives";
import { AccountSecurityPanel } from "@/components/AccountSecurityPanel";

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
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    setError("");
    setSaving(true);
    try {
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
      } else {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Could not update profile.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <form
        onSubmit={handleSave}
        className="glass-card rounded-3xl p-5 sm:p-6 space-y-4 text-xs"
      >
        <h3 className="text-sm font-bold">Profile Details</h3>
        {saved && <AlertBanner variant="success" message="Profile updated." />}
        {error && <AlertBanner variant="error" message={error} />}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-semibold mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Company Name</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Phone</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Billing Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 font-semibold btn-espresso rounded-full disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Profile"}
        </button>
      </form>

      <AccountSecurityPanel email={data.user.email} role="client" />
    </div>
  );
}

export default function ClientProfilePage() {
  return (
    <ClientShell title="My Profile & Security">
      {(data, reload) => <ProfileForm data={data} reload={reload} />}
    </ClientShell>
  );
}
