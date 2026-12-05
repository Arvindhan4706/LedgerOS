"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertBanner } from "@/components/UiPrimitives";

function ResetPasswordInner() {
  const params = useSearchParams();
  const token = params.get("token") || "";
  const [newPassword, setNewPassword] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset", token, newPassword }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || "Failed to reset password");
      return;
    }
    setDone(true);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f6f6f8] dark:bg-[#14131f] px-4">
      <div className="w-full max-w-md glass-card rounded-3xl p-8">
        <h1 className="text-lg font-bold mb-4">Choose a New Password</h1>
        {error && <AlertBanner variant="error" message={error} />}
        {done ? (
          <div className="space-y-4">
            <AlertBanner variant="success" message="Password updated. You can now sign in." />
            <Link href="/login" className="block text-center py-2 text-sm font-semibold btn-espresso rounded-full">
              Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 mt-3">
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-black/10 dark:border-white/15"
            />
            <button type="submit" className="w-full py-2 text-sm font-semibold btn-espresso rounded-full">
              Update Password
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordInner />
    </Suspense>
  );
}
