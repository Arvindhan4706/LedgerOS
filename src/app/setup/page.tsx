"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertBanner } from "@/components/UiPrimitives";

export default function SetupOwnerPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [alreadyConfigured, setAlreadyConfigured] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/auth/setup-owner")
      .then((r) => r.json())
      .then((d) => {
        if (d.ownerConfigured) setAlreadyConfigured(true);
        setChecking(false);
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/setup-owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, password }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Setup failed");
        return;
      }
      router.push("/onboarding");
    } finally {
      setLoading(false);
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center text-xs text-[#5c554e]">
        Checking workspace status...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md glass-card rounded-[30px] p-8 sm:p-10">
        <h1 className="font-editorial text-2xl font-medium">Private Owner Setup</h1>
        {alreadyConfigured ? (
          <div className="mt-4 space-y-4">
            <AlertBanner
              variant="info"
              message="The owner account is already configured. Public registration is disabled."
            />
            <Link
              href="/login"
              className="block text-center btn-espresso py-2.5 text-sm font-semibold rounded-full"
            >
              Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 mt-4">
            <p className="text-xs text-[#5c554e]">
              Create your single personal owner login.
            </p>
            {error && <AlertBanner variant="error" message={error} />}
            <input
              type="text"
              required
              placeholder="Your Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-4 py-2.5 text-sm rounded-2xl border border-black/10 bg-white/70"
            />
            <input
              type="email"
              required
              placeholder="Owner Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-2.5 text-sm rounded-2xl border border-black/10 bg-white/70"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Password (min 8 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2.5 text-sm rounded-2xl border border-black/10 bg-white/70"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full btn-espresso py-3 text-sm font-semibold rounded-full"
            >
              {loading ? "Configuring..." : "Create Owner Account"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
