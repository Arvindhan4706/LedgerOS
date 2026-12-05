"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertBanner } from "@/components/UiPrimitives";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "request_reset", email }),
    });
    setSent(true);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f6f6f8] dark:bg-[#14131f] px-4">
      <div className="w-full max-w-md glass-card rounded-3xl p-8">
        <h1 className="text-lg font-bold mb-2">Reset Password</h1>
        {sent ? (
          <AlertBanner
            variant="success"
            message="If an account matches that email, a password reset link has been queued."
          />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your account email"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-black/10 dark:border-white/15"
            />
            <button
              type="submit"
              className="w-full py-2 text-sm font-semibold btn-espresso rounded-full"
            >
              Send Reset Link
            </button>
          </form>
        )}
        <div className="mt-4 text-center text-xs">
          <Link href="/login" className="text-[#8b6b4a] dark:text-[#d6b38a] hover:underline">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
