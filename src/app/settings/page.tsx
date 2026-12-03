"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  KeyRound,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  Wallet,
  ArrowRight,
  Lock,
  Mail,
  AtSign,
  Send,
  BadgeCheck,
} from "lucide-react";

export default function SettingsPage() {
  const [session, setSession] = useState<any>(null);
  const [loadingSession, setLoadingSession] = useState(true);

  // Passkey activation state
  const [passkeyInput, setPasskeyInput] = useState("");
  const [activating, setActivating] = useState(false);
  const [activationResult, setActivationResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  async function loadSession() {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      const data = await res.json();
      if (data.authenticated) {
        setSession(data);
      }
    } catch (err) {
      console.error("Failed to load user session:", err);
    } finally {
      setLoadingSession(false);
    }
  }

  useEffect(() => {
    loadSession();
  }, []);

  async function handleActivatePasskey(e: React.FormEvent) {
    e.preventDefault();
    if (!passkeyInput.trim()) return;

    setActivating(true);
    setActivationResult(null);

    try {
      const res = await fetch("/api/user/activate-passkey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passkey: passkeyInput.trim() }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setActivationResult({
          success: false,
          message: data.error || "Invalid passkey. Please verify and try again.",
        });
      } else {
        setActivationResult({
          success: true,
          message: data.message || "VIP passkey activated.",
        });
        setPasskeyInput("");
        await loadSession();
      }
    } catch (err: any) {
      setActivationResult({
        success: false,
        message: err.message || "Network error while activating passkey.",
      });
    } finally {
      setActivating(false);
    }
  }

  const user = session?.user;
  const isVip = Boolean(session?.isVip || session?.role === "ADMIN");
  const isGoogle = session?.authProvider === "google";
  const displayName = user?.name || user?.username || "Account";
  const initials = displayName
    .split(/\s+/)
    .map((p: string) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  if (loadingSession) {
    return (
      <div className="max-w-3xl mx-auto py-16 flex items-center justify-center gap-2.5 text-xs font-medium text-[#5B625F]">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading account settings...</span>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto pb-16 space-y-6 animate-fadeIn">
      {/* Page Header */}
      <div className="pb-4 border-b border-[#E4E0D3] flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#111413] tracking-tight">
            Account &amp; Settings
          </h1>
          <p className="text-xs text-[#5B625F] mt-1">
            Your profile, authentication method, wallet summary, and VIP access.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isGoogle && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#E4E0D3] text-[11px] font-semibold text-[#111413]">
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              Google Account
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border ${
              isVip
                ? "bg-[#111413] text-[#D4F04F] border-[#111413]"
                : "bg-[#FAF9F5] text-[#5B625F] border-[#E4E0D3]"
            }`}
          >
            {isVip ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                {session?.role === "ADMIN" ? "Administrator" : "VIP Wholesale"}
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                Standard Tier
              </>
            )}
          </span>
        </div>
      </div>

      {/* ── Profile Card ── */}
      <div className="bg-white rounded-3xl border border-[#E4E0D3] p-6 sm:p-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#111413] text-[#D4F04F] flex items-center justify-center text-lg font-bold tracking-tight shrink-0">
              {initials || "A"}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-lg font-bold text-[#111413] truncate">
                  {displayName}
                </h2>
                <BadgeCheck className="w-4 h-4 text-[#111413] shrink-0" />
              </div>
              <p className="text-xs text-[#5B625F] truncate">
                {user?.email || `@${user?.username || "member"}`}
              </p>
            </div>
          </div>

          <Link
            href="/wallet"
            className="inline-flex items-center justify-between sm:justify-center gap-3 px-4 py-2.5 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3] hover:border-[#111413]/30 transition-colors"
          >
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#111413]" />
              <span className="text-xs font-medium text-[#5B625F]">Balance</span>
            </div>
            <span className="text-sm font-bold font-mono text-[#111413]">
              ₹{Number(user?.walletBalance ?? 0).toFixed(2)}
            </span>
          </Link>
        </div>

        {/* Clean Key-Value Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E4E0D3]/70">
          <div className="p-3.5 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5B625F]">
              <AtSign className="w-3 h-3" />
              <span>Username</span>
            </div>
            <p className="mt-1 text-sm font-semibold text-[#111413] truncate">
              {user?.username || "—"}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5B625F]">
              <Mail className="w-3 h-3" />
              <span>Email</span>
            </div>
            <p className="mt-1 text-sm font-semibold text-[#111413] truncate">
              {user?.email || "Not linked"}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5B625F]">
              <Send className="w-3 h-3" />
              <span>Telegram</span>
            </div>
            <p className="mt-1 text-sm font-semibold text-[#111413] truncate">
              {user?.telegramUsername ? `@${user.telegramUsername.replace(/^@/, "")}` : "Not linked"}
            </p>
          </div>
        </div>
      </div>

      {/* ── VIP Passkey Activation ── */}
      <div className="bg-white rounded-3xl border border-[#E4E0D3] p-6 sm:p-7 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#111413] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#111413]" />
              <span>VIP Wholesale Passkey</span>
            </h2>
            <p className="text-xs text-[#5B625F] mt-0.5">
              {isVip
                ? "Your account has 0% markup wholesale pricing enabled."
                : "Redeem an admin-issued passkey to unlock wholesale provider pricing."}
            </p>
          </div>
          {isVip && session?.remainingDays !== undefined && session?.remainingDays !== null && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF9F5] border border-[#E4E0D3] text-[11px] font-semibold text-[#111413] shrink-0">
              <Clock className="w-3 h-3 text-[#5B625F]" />
              {session.remainingDays}d left
            </span>
          )}
        </div>

        <form onSubmit={handleActivatePasskey} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5B625F]" />
            <input
              type="text"
              value={passkeyInput}
              onChange={(e) => {
                setPasskeyInput(e.target.value);
                setActivationResult(null);
              }}
              placeholder="Enter VIP passkey code..."
              disabled={activating}
              className="w-full bg-[#FAF9F5] border border-[#E4E0D3] rounded-xl pl-10 pr-3.5 py-2.5 text-xs font-mono font-semibold text-[#111413] outline-none focus:border-[#111413] focus:bg-white transition-all disabled:opacity-50"
            />
          </div>
          <button
            type="submit"
            disabled={activating || !passkeyInput.trim()}
            className="px-5 py-2.5 rounded-xl bg-[#111413] hover:bg-[#232826] active:scale-[0.98] text-white text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:pointer-events-none shrink-0"
          >
            {activating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#D4F04F]" />
            )}
            <span>{isVip ? "Switch Passkey" : "Activate Passkey"}</span>
          </button>
        </form>

        {activationResult && (
          <div
            className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-medium ${
              activationResult.success
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-900"
            }`}
          >
            {activationResult.success ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{activationResult.message}</span>
          </div>
        )}
      </div>

      {/* ── Developer API ── */}
      <div className="bg-white rounded-3xl border border-[#E4E0D3] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-[#111413]">Developer API</h2>
          <p className="text-xs text-[#5B625F] mt-0.5">
            Generate API keys and integrate automated order workflows.
          </p>
        </div>
        <Link
          href="/api-keys"
          className="px-4 py-2.5 rounded-xl bg-[#FAF9F5] border border-[#E4E0D3] hover:border-[#111413]/40 text-xs font-semibold text-[#111413] transition-colors inline-flex items-center gap-2 self-start sm:self-auto"
        >
          <span>Manage API Keys</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
