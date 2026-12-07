"use client";

import React, { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AlertBanner } from "@/components/UiPrimitives";

export default function AcceptInvitePage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pendingApproval, setPendingApproval] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/accept-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: params.token,
          password,
          fullName: fullName || undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Invalid or expired invitation");
        return;
      }
      if (d.pendingApproval) {
        setPendingApproval(true);
        return;
      }
      router.push(d.redirectTo || "/client");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md glass-card rounded-[30px] p-8 sm:p-10">
        <h1 className="font-editorial text-2xl font-medium">
          Accept Client Portal Invitation
        </h1>
        <p className="text-xs text-[#5c554e] mt-1 mb-5">
          Set your password to access your projects, milestones, files, estimates, and invoices.
        </p>
        {error && (
          <div className="mb-4">
            <AlertBanner variant="error" message={error} />
          </div>
        )}
        {pendingApproval ? (
          <div className="space-y-4">
            <AlertBanner
              variant="success"
              message="Your password has been set! Your account is now pending approval by the studio owner. You can sign in once approved."
            />
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            placeholder="Your Name (Optional)"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-4 py-2.5 text-sm rounded-2xl border border-black/10 bg-white/70"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Choose a Password (min 8 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-4 py-2.5 text-sm rounded-2xl border border-black/10 bg-white/70"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full btn-espresso py-3 text-sm font-semibold rounded-full"
          >
            {loading ? "Activating..." : "Set Password & Request Access"}
          </button>
        </form>
        )}
      </div>
    </div>
  );
}
