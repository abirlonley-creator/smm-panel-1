"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  Layers,
  FileCode2,
  LogOut,
  Plus,
  Copy,
  Check,
} from "lucide-react";

export default function SettingsPage() {
  const router = useRouter();
  const [session, setSession] = useState<any>(null);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [copiedUser, setCopiedUser] = useState(false);

  // Passkey activation state
  const [passkeyInput, setPasskeyInput] = useState("");
  const [activating, setActivating] = useState(false);
  const [activationResult, setActivationResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  async function loadSession() {
    try {
      const [sessRes, walletRes] = await Promise.all([
        fetch("/api/auth/session", { cache: "no-store" }),
        fetch("/api/wallet", { cache: "no-store" }).catch(() => null),
      ]);
      const data = await sessRes.json();
      if (data.authenticated) {
        setSession(data);
      }
      if (walletRes && walletRes.ok) {
        const wData = await walletRes.json();
        if (typeof wData?.balance === "number") {
          setWalletBalance(wData.balance);
        } else if (typeof wData?.walletBalance === "number") {
          setWalletBalance(wData.walletBalance);
        }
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

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
  }

  function handleCopyUsername(text: string) {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedUser(true);
    setTimeout(() => setCopiedUser(false), 1800);
  }

  const user = session?.user;
  const isVip = Boolean(session?.isVip || session?.role === "ADMIN");
  const isGoogle = session?.authProvider === "google";
  const displayName = user?.name || user?.username || "Account";
  const effectiveBalance =
    walletBalance !== null ? walletBalance : Number(user?.walletBalance ?? 0);
  const initials = displayName
    .split(/\s+/)
    .map((p: string) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  if (loadingSession) {
    return (
      <div className="max-w-5xl mx-auto py-20 flex items-center justify-center gap-2.5 text-xs font-medium text-[#5B625F]">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading account settings...</span>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto pt-2 pb-16 space-y-6 animate-fadeIn">
      {/* ── Rich Hero Profile Banner ── */}
      <div className="relative overflow-hidden rounded-3xl bg-[#111413] text-white p-6 sm:p-8 border border-[#232826] shadow-xl">
        <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#D4F04F]/10 blur-3xl" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left: Avatar + Name + Badges */}
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="w-16 h-16 rounded-2xl bg-[#D4F04F] text-[#111413] flex items-center justify-center text-xl font-black tracking-tight shrink-0 shadow-lg">
              {initials || "A"}
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight truncate">
                  {displayName}
                </h1>
                <BadgeCheck className="w-5 h-5 text-[#D4F04F] shrink-0" />
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    isVip
                      ? "bg-[#D4F04F] text-[#111413]"
                      : "bg-white/10 text-white/80 border border-white/15"
                  }`}
                >
                  <ShieldCheck className="w-3 h-3" />
                  {session?.role === "ADMIN"
                    ? "Administrator"
                    : isVip
                      ? "VIP Wholesale"
                      : "Standard Tier"}
                </span>
                {isGoogle && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white text-[#111413] text-[11px] font-semibold">
                    <svg className="w-3 h-3" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                    </svg>
                    Google Connected
                  </span>
                )}
              </div>
              <p className="text-xs text-white/60 truncate">
                {user?.email || `@${user?.username || "member"}`}
              </p>
            </div>
          </div>

          {/* Right: Live Wallet + Rich Quick Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-4 py-2.5 rounded-2xl bg-white/10 border border-white/15 flex items-center gap-2.5">
              <Wallet className="w-4 h-4 text-[#D4F04F]" />
              <div>
                <div className="text-[10px] uppercase tracking-wider text-white/60 font-semibold">
                  Wallet Balance
                </div>
                <div className="text-sm font-bold font-mono text-white">
                  ₹{effectiveBalance.toFixed(2)}
                </div>
              </div>
            </div>

            <Link
              href="/wallet"
              className="px-4 py-3 rounded-2xl bg-[#D4F04F] hover:bg-[#c5e33d] active:scale-[0.98] text-[#111413] text-xs font-bold transition-all inline-flex items-center gap-1.5 shadow-md"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Add Funds</span>
            </Link>

            <Link
              href="/orders"
              className="px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 active:scale-[0.98] text-white text-xs font-semibold transition-all inline-flex items-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Orders</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-3 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/25 active:scale-[0.98] text-rose-200 text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Main 2-Column Rich Grid ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Account Profile Details (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-[#E4E0D3] p-6 sm:p-7 space-y-5 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#111413]">
                Account Profile
              </h2>
              <p className="text-xs text-[#5B625F] mt-0.5">
                Your verified identity and connected channels.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopyUsername(user?.username || "")}
              className="px-3 py-1.5 rounded-xl bg-[#FAF9F5] hover:bg-[#F0EDE4] border border-[#E4E0D3] text-[11px] font-semibold text-[#111413] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {copiedUser ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3 text-[#5B625F]" />
                  <span>Copy @user</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="p-4 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3]">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5B625F]">
                <AtSign className="w-3.5 h-3.5" />
                <span>Username</span>
              </div>
              <p className="mt-1.5 text-sm font-bold text-[#111413] truncate">
                @{user?.username || "—"}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3]">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5B625F]">
                <Mail className="w-3.5 h-3.5" />
                <span>Email Address</span>
              </div>
              <p className="mt-1.5 text-sm font-bold text-[#111413] truncate">
                {user?.email || "Not linked"}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3]">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5B625F]">
                <Send className="w-3.5 h-3.5" />
                <span>Telegram</span>
              </div>
              <p className="mt-1.5 text-sm font-bold text-[#111413] truncate">
                {user?.telegramUsername
                  ? `@${user.telegramUsername.replace(/^@/, "")}`
                  : "Not linked"}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3]">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5B625F]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Sign-In Method</span>
              </div>
              <p className="mt-1.5 text-sm font-bold text-[#111413]">
                {isGoogle ? "Google OAuth" : "Passkey / Password"}
              </p>
            </div>
          </div>
        </div>

        {/* Right: VIP Passkey + Developer API (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* VIP Passkey */}
          <div className="bg-white rounded-3xl border border-[#E4E0D3] p-6 space-y-4 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#111413] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#111413]" />
                  <span>VIP Wholesale Passkey</span>
                </h2>
                <p className="text-xs text-[#5B625F] mt-0.5">
                  {isVip
                    ? "0% markup wholesale pricing is active."
                    : "Redeem an admin passkey for 0% markup."}
                </p>
              </div>
              {isVip &&
                session?.remainingDays !== undefined &&
                session?.remainingDays !== null && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF9F5] border border-[#E4E0D3] text-[11px] font-bold text-[#111413] shrink-0">
                    <Clock className="w-3 h-3 text-[#5B625F]" />
                    {session.remainingDays}d
                  </span>
                )}
            </div>

            <form onSubmit={handleActivatePasskey} className="space-y-2.5">
              <div className="relative">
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
                className="w-full py-2.5 rounded-xl bg-[#111413] hover:bg-[#232826] active:scale-[0.98] text-white text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
              >
                {activating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-[#D4F04F]" />
                )}
                <span>{isVip ? "Switch Passkey" : "Activate VIP Passkey"}</span>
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

          {/* Developer API */}
          <div className="bg-white rounded-3xl border border-[#E4E0D3] p-6 space-y-4 shadow-xs">
            <div>
              <h2 className="text-base font-bold text-[#111413]">
                Developer &amp; API Access
              </h2>
              <p className="text-xs text-[#5B625F] mt-0.5">
                Automate orders and inspect API endpoints.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/api-keys"
                className="px-3.5 py-2.5 rounded-xl bg-[#111413] hover:bg-[#232826] active:scale-[0.98] text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#D4F04F]" />
                <span>API Keys</span>
              </Link>
              <Link
                href="/api-docs"
                className="px-3.5 py-2.5 rounded-xl bg-[#FAF9F5] hover:bg-[#F0EDE4] border border-[#E4E0D3] active:scale-[0.98] text-[#111413] text-xs font-bold transition-all flex items-center justify-center gap-1.5"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                <span>API Docs</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
