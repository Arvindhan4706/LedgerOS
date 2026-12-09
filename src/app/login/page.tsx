"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { AlertBanner } from "@/components/UiPrimitives";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, rememberMe }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed");
        return;
      }
      if (data.user?.role === "client") {
        router.push("/client");
      } else if (!data.user?.onboardingCompleted) {
        router.push("/onboarding");
      } else {
        router.push("/app");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md glass-card rounded-[30px] p-8 sm:p-10">
        <div className="mb-7">
          <Link href="/" className="inline-flex items-center gap-2.5 text-xs font-bold tracking-[0.18em] uppercase text-[#1f1c19] dark:text-white">
            <span className="w-8 h-8 rounded-full bg-[#24211e] text-white flex items-center justify-center text-[11px]">
              LO
            </span>
            LedgerOS
          </Link>
          <h1 className="font-editorial text-3xl font-medium text-[#1f1c19] dark:text-white mt-5">
            Welcome Back
          </h1>
          <p className="text-xs text-[#5c554e] dark:text-[#b7afa6] mt-1">
            Sign in with your account credentials to continue.
          </p>
        </div>

        {error && (
          <div className="mb-4">
            <AlertBanner variant="error" message={error} />
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5 text-[#5c554e]">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-4 py-2.5 text-sm rounded-2xl border border-black/10 dark:border-white/15 bg-white/70 dark:bg-white/5 focus:outline-none focus:ring-2 focus:ring-[#8b6b4a]/40"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#5c554e]">Password</label>
              <Link href="/forgot-password" className="text-xs text-[#8b6b4a] hover:underline font-medium">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 pr-11 text-sm rounded-2xl border border-black/10 dark:border-white/15 bg-white/70 dark:bg-white/5 focus:outline-none focus:ring-2 focus:ring-[#8b6b4a]/40"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5c554e] hover:text-[#1f1c19] dark:text-[#b7afa6] dark:hover:text-white p-1"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#5c554e] dark:text-[#b7afa6]">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded border-black/20"
            />
            Keep me signed in for 30 days
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full btn-espresso inline-flex items-center justify-center gap-2 py-3 text-sm font-semibold rounded-full shadow-md disabled:opacity-50"
          >
            <span>{loading ? "Signing in..." : "Sign In"}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
