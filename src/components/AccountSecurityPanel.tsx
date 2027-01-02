"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  ShieldAlert,
  Trash2,
  CheckCircle2,
} from "lucide-react";
import { AlertBanner, Modal } from "@/components/UiPrimitives";
import { useToast } from "@/components/ui/toast-provider";
import { clearAllCache } from "@/lib/client-cache";

export function AccountSecurityPanel({
  email,
  role,
}: {
  email: string;
  role: "owner" | "client";
}) {
  const router = useRouter();
  const { toast } = useToast();

  // Update Password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [updatingPwd, setUpdatingPwd] = useState(false);
  const [pwdMsg, setPwdMsg] = useState("");
  const [pwdErr, setPwdErr] = useState("");

  // Forgot Password quick reset state
  const [sendingReset, setSendingReset] = useState(false);
  const [resetStatus, setResetStatus] = useState<{
    variant: "success" | "warning" | "error";
    message: string;
  } | null>(null);

  // Logout state
  const [loggingOut, setLoggingOut] = useState(false);

  // Delete Account modal state
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [showDeletePwd, setShowDeletePwd] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState("");

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg("");
    setPwdErr("");

    if (newPassword.length < 8) {
      setPwdErr("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdErr("New password and confirmation do not match.");
      return;
    }

    setUpdatingPwd(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change",
          currentPassword,
          newPassword,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = d.error || "Failed to update password.";
        setPwdErr(msg);
        toast({ variant: "error", title: "Password update failed", description: msg });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwdMsg("Password updated successfully. Other active sessions have been signed out.");
      toast({ variant: "success", title: "Password updated" });
    } finally {
      setUpdatingPwd(false);
    }
  };

  const handleSendResetLink = async () => {
    setResetStatus(null);
    setSendingReset(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request_reset", email }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResetStatus({
          variant: "error",
          message: d.error || "Could not send password reset email.",
        });
        return;
      }
      if (d.emailStatus === "not_configured") {
        setResetStatus({
          variant: "warning",
          message:
            "Email delivery (SMTP) is not configured on this server yet. Please update your password using your current password above, or configure SMTP to receive reset emails.",
        });
      } else if (d.emailStatus === "failed") {
        setResetStatus({
          variant: "error",
          message: "Could not deliver the reset email. Please check SMTP configuration.",
        });
      } else {
        setResetStatus({
          variant: "success",
          message: `Password reset link sent to ${email}. It expires in 1 hour.`,
        });
        toast({ variant: "success", title: "Reset link sent", description: `Check ${email}` });
      }
    } finally {
      setSendingReset(false);
    }
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      clearAllCache();
      try {
        window.sessionStorage.removeItem("ledgeros:auth-context");
        window.sessionStorage.removeItem("ledgeros_unread_cache");
      } catch {
        // ignore storage errors
      }
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
    } finally {
      setLoggingOut(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteErr("");

    if (deleteConfirmText.trim().toUpperCase() !== "DELETE") {
      setDeleteErr('Please type "DELETE" to confirm account deletion.');
      return;
    }
    if (!deletePassword) {
      setDeleteErr("Please enter your current password to confirm.");
      return;
    }

    setDeleting(true);
    try {
      const res = await fetch("/api/auth/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: deletePassword }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteErr(d.error || "Failed to delete account.");
        return;
      }
      clearAllCache();
      try {
        window.sessionStorage.removeItem("ledgeros:auth-context");
        window.sessionStorage.removeItem("ledgeros_unread_cache");
      } catch {
        // ignore storage errors
      }
      toast({ variant: "success", title: "Account deleted" });
      router.push("/login");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {/* 1. Update Password */}
      <form
        onSubmit={handleUpdatePassword}
        className="glass-card rounded-3xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#8b6b4a]" />
              Update Password
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Change your sign-in password. All other devices will be signed out automatically.
            </p>
          </div>
          <Link
            href="/forgot-password"
            className="text-[11px] font-semibold text-[#8b6b4a] hover:underline whitespace-nowrap"
          >
            Forgot password?
          </Link>
        </div>

        {pwdMsg && <AlertBanner variant="success" message={pwdMsg} />}
        {pwdErr && <AlertBanner variant="error" message={pwdErr} />}
        {resetStatus && (
          <AlertBanner
            variant={resetStatus.variant === "warning" ? "warning" : resetStatus.variant}
            message={resetStatus.message}
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold mb-1">Current Password</label>
            <div className="relative">
              <input
                type={showCurrent ? "text" : "password"}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current"
                className="w-full pl-3 pr-9 py-2 rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((s) => !s)}
                aria-label={showCurrent ? "Hide current password" : "Show current password"}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">New Password</label>
            <div className="relative">
              <input
                type={showNew ? "text" : "password"}
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="w-full pl-3 pr-9 py-2 rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
              />
              <button
                type="button"
                onClick={() => setShowNew((s) => !s)}
                aria-label={showNew ? "Hide new password" : "Show new password"}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">Confirm New Password</label>
            <div className="relative">
              <input
                type={showConfirm ? "text" : "password"}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new"
                className="w-full pl-3 pr-9 py-2 rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((s) => !s)}
                aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
              >
                {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={updatingPwd}
            className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold btn-espresso rounded-full disabled:opacity-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {updatingPwd ? "Updating..." : "Update Password"}
          </button>
          <button
            type="button"
            onClick={handleSendResetLink}
            disabled={sendingReset}
            className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold border border-black/10 dark:border-white/15 rounded-full hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-50"
          >
            <Mail className="w-3.5 h-3.5" />
            {sendingReset ? "Sending..." : "Email Password Reset Link"}
          </button>
        </div>
      </form>

      {/* 2. Session & Logout */}
      <div className="glass-card rounded-3xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold flex items-center gap-2">
            <LogOut className="w-4 h-4 text-[#8b6b4a]" />
            Session &amp; Sign Out
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Signed in as <span className="font-semibold text-[#1f1c19] dark:text-white">{email}</span>{" "}
            <span className="uppercase text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-black/5 dark:bg-white/10 ml-1">
              {role}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold border border-black/10 dark:border-white/15 rounded-full hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50"
        >
          <LogOut className="w-3.5 h-3.5" />
          {loggingOut ? "Signing out..." : "Sign Out"}
        </button>
      </div>

      {/* 3. Danger Zone: Delete Account */}
      <div className="rounded-3xl p-5 sm:p-6 border border-rose-200 dark:border-rose-500/30 bg-rose-50/50 dark:bg-rose-500/5 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" />
            Danger Zone — Delete Account
          </h3>
          <p className="text-[11px] text-rose-700/80 dark:text-rose-300/80 mt-1">
            {role === "owner"
              ? "Permanently deletes your owner account, workspace, clients, projects, invoices, payments, and all stored data. Download a backup first if you need to keep records."
              : "Permanently deletes your client portal login account and disables portal access. Existing invoices and project history remain archived with the studio."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setDeletePassword("");
            setDeleteConfirmText("");
            setDeleteErr("");
            setDeleteOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-full"
        >
          <Trash2 className="w-3.5 h-3.5" /> Delete My Account
        </button>
      </div>

      {/* Delete Account Confirmation Modal */}
      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Confirm Account Deletion"
      >
        <form onSubmit={handleDeleteAccount} className="space-y-4 text-xs">
          <AlertBanner
            variant="error"
            message={
              role === "owner"
                ? "This action cannot be undone. All business records, invoices, and client data will be permanently deleted."
                : "This action cannot be undone. Your client portal login will be permanently deleted and access revoked."
            }
          />
          {deleteErr && <AlertBanner variant="error" message={deleteErr} />}
          <div>
            <label className="block font-semibold mb-1">Current Password *</label>
            <div className="relative">
              <input
                type={showDeletePwd ? "text" : "password"}
                required
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full pl-3 pr-9 py-2 rounded-lg border border-black/10 dark:border-white/15 bg-transparent"
              />
              <button
                type="button"
                onClick={() => setShowDeletePwd((s) => !s)}
                aria-label={showDeletePwd ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
              >
                {showDeletePwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">
              Type <span className="font-mono font-bold text-rose-600">DELETE</span> to confirm *
            </label>
            <input
              type="text"
              required
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
              className="w-full px-3 py-2 rounded-lg border border-black/10 dark:border-white/15 bg-transparent font-mono"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDeleteOpen(false)}
              className="px-4 py-2 font-semibold border border-black/10 dark:border-white/15 rounded-full"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={deleting}
              className="px-4 py-2 font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-full disabled:opacity-50"
            >
              {deleting ? "Deleting..." : "Permanently Delete"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
