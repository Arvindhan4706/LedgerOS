"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertBanner } from "@/components/UiPrimitives";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{
    variant: "success" | "warning" | "error";
    message: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request_reset", email }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus({
          variant: "error",
          message: d.error || "Could not process password reset request.",
        });
        return;
      }
      if (d.emailStatus === "not_configured") {
        setStatus({
          variant: "warning",
          message:
            "Email delivery (SMTP) is not configured on this server yet. Contact the workspace administrator or sign in and change your password from Settings / Profile.",
        });
      } else if (d.emailStatus === "failed") {
        setStatus({
          variant: "error",
          message: "Failed to send the password reset email. Please try again later.",
        });
      } else {
        setStatus({
          variant: "success",
          message:
            "If an account matches that email, a password reset link has been sent. Please check your inbox (and spam folder).",
        });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f6f6f8] dark:bg-[#14131f] px-4">
      <div className="w-full max-w-md glass-card rounded-3xl p-8">
        <h1 className="text-lg font-bold mb-1">Forgot Password</h1>
        <p className="text-xs text-[#5c554e] dark:text-[#b7afa6] mb-4">
          Enter your owner or client account email and we&apos;ll send a reset link.
        </p>
        {status ? (
          <AlertBanner variant={status.variant} message={status.message} />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your account email"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2 text-sm font-semibold btn-espresso rounded-full disabled:opacity-50"
            >
              {loading ? "Sending..." : "Send Reset Link"}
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
