"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Navigation } from "@/components/Navigation";
import { AppHeader } from "@/components/AppHeader";
import { AnnouncementTicker } from "@/components/AnnouncementTicker";
import { MaintenanceScreen } from "@/components/MaintenanceScreen";
import { TermsAcceptanceModal } from "@/components/agreement/TermsAcceptanceModal";
import { WhatsNewModal } from "@/components/WhatsNewModal";
import { ShieldAlert, ArrowRight } from "lucide-react";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLoginPage = pathname === "/login";
  const isSignupPage = pathname === "/signup";
  const isLandingPage = pathname === "/";
  const isApiDocsPage = pathname === "/api-docs";
  const isMaintenancePage = pathname === "/maintenance";
  const isLegalPage = pathname === "/privacy" || pathname === "/terms";

  const [underMaintenance, setUnderMaintenance] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [maintInfo, setMaintInfo] = useState<{ title?: string; message?: string; supportTelegram?: string }>({});
  const [needsTelegram, setNeedsTelegram] = useState(false);
  const [skippedTelegram, setSkippedTelegram] = useState(false);
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [tgInput, setTgInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [tgError, setTgError] = useState<string | null>(null);
  const [tgSaving, setTgSaving] = useState(false);

  // Check if logged-in user still needs to provide their real Telegram username (e.g. Google Sign-In)
  useEffect(() => {
    if (isLoginPage || isSignupPage || isLandingPage || isApiDocsPage || isMaintenancePage || isLegalPage) return;
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const uid = data?.user?.id || null;
        if (uid) setSessionUserId(uid);
        if (data?.authenticated && data?.needsTelegramUsername) {
          const dismissed =
            typeof window !== "undefined" && uid
              ? window.localStorage.getItem(`aura_tg_prompt_dismissed_${uid}`) === "1"
              : false;
          if (!dismissed) {
            if (typeof data?.name === "string" && data.name.trim()) {
              setNameInput((prev) => prev || data.name.trim());
            }
            setNeedsTelegram(true);
          } else {
            setNeedsTelegram(false);
          }
        } else {
          setNeedsTelegram(false);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname, isLoginPage, isSignupPage, isLandingPage, isApiDocsPage, isMaintenancePage, isLegalPage]);

  function handleSkipTelegram() {
    setSkippedTelegram(true);
    setNeedsTelegram(false);
    if (typeof window !== "undefined" && sessionUserId) {
      try {
        window.localStorage.setItem(`aura_tg_prompt_dismissed_${sessionUserId}`, "1");
      } catch {
        // ignore storage errors
      }
    }
  }

  async function handleSaveTelegram(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = nameInput.trim();
    const clean = tgInput.trim().replace(/^@+/, "");
    if (cleanName.length < 2) {
      setTgError("Please enter your real name (at least 2 characters).");
      return;
    }
    if (!/^[a-zA-Z0-9_]{5,32}$/.test(clean)) {
      setTgError("Enter a valid Telegram username (5–32 chars: letters, numbers, underscores).");
      return;
    }
    setTgSaving(true);
    setTgError(null);
    try {
      const res = await fetch("/api/user/telegram-username", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cleanName, telegramUsername: clean }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setTgError(data?.error || "Failed to save profile.");
      } else {
        setNeedsTelegram(false);
        if (typeof window !== "undefined") {
          if (sessionUserId) {
            try {
              window.localStorage.removeItem(`aura_tg_prompt_dismissed_${sessionUserId}`);
            } catch {
              // ignore
            }
          }
          window.dispatchEvent(new Event("auth-changed"));
        }
      }
    } catch {
      setTgError("Network error. Please try again.");
    } finally {
      setTgSaving(false);
    }
  }

  // Monitor maintenance and admin status (visibility-aware, 60s interval, skipped on public pages)
  useEffect(() => {
    if (isLoginPage || isSignupPage || isLandingPage || isApiDocsPage || isLegalPage) return;
    let active = true;

    async function checkMaintenance() {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const res = await fetch("/api/system/maintenance", { cache: "no-store" });
        const data = await res.json();
        if (active && data.success) {
          setUnderMaintenance(Boolean(data.underMaintenance));
          setIsAdmin(Boolean(data.isAdmin));
          if (data.title || data.message) {
            setMaintInfo({
              title: data.title,
              message: data.message,
              supportTelegram: data.supportTelegram,
            });
          }
        }
      } catch {
        // ignore network hiccup
      }
    }

    checkMaintenance();
    const interval = setInterval(checkMaintenance, 60000);
    const onVis = () => {
      if (!document.hidden) checkMaintenance();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [isLoginPage, isSignupPage, isLandingPage, isApiDocsPage, isLegalPage]);

  if (isLoginPage || isSignupPage || isLandingPage || isApiDocsPage || isMaintenancePage || isLegalPage) {
    return <>{children}</>;
  }

  // If Under Update mode is enabled and user is NOT an admin:
  // Lock standard user access completely across all pages.
  // The administrator is NEVER locked out and can view and use every single panel!
  if (underMaintenance && !isAdmin) {
    return (
      <MaintenanceScreen
        customTitle={maintInfo.title}
        customMessage={maintInfo.message}
        supportTelegram={maintInfo.supportTelegram}
        onRestored={() => setUnderMaintenance(false)}
      />
    );
  }

  return (
    <>
      <TermsAcceptanceModal />
      <WhatsNewModal />
      <Navigation />
      <div className="lg:pl-64 flex flex-col min-h-screen">
        {/* Administrator Under Update Mode Alert Banner */}
        {underMaintenance && isAdmin && (
          <div className="bg-[#FBF0DC] border-b border-[#B7791F]/30 px-4 py-2.5 text-xs text-[#B7791F] flex flex-col sm:flex-row sm:items-center justify-between gap-2 z-30 animate-fadeIn">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#B7791F] animate-pulse shrink-0" />
              <span className="font-semibold text-amber-950">
                Under Update Mode Active: Standard users are locked out and see the update screen. As administrator, you have full access to every panel.
              </span>
            </div>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1 font-bold text-amber-950 underline hover:text-amber-800 text-[11px] shrink-0"
            >
              <span>Admin Panel Controls</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        )}

        <div className="lg:sticky lg:top-0 lg:z-40">
          <AnnouncementTicker />
          <AppHeader />
        </div>
        <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8">
          {children}
        </main>
        <footer className="border-t border-[#E4E0D3] py-4 sm:py-6 px-4 sm:px-8 text-xs text-[#5B625F] flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4 max-w-7xl mx-auto w-full">
          <div className="flex items-center gap-2">
            <img
              src="/brand/logos/mark-on-light.svg"
              alt="AuraSMM"
              className="w-4 h-4 inline-block shrink-0"
            />
            <span className="font-medium text-[#111413]">AuraSMM Minimalist Panel & Growth Planner</span>
          </div>
          <div className="flex items-center gap-4 text-xs text-[#5B625F]/60">
            <span>{underMaintenance ? "Under Update (Admin Mode)" : "All systems operational"}</span>
          </div>
        </footer>
      </div>

      {/* Optional Profile Completion Modal (e.g. after Google Sign-In) */}
      {needsTelegram && !skippedTelegram && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[100] bg-[#111413]/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-[#FAF9F5] border border-[#E4E0D3] rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#D4F04F] text-[#111413] flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#111413]">
                  Complete Your Profile
                </h2>
                <p className="text-xs text-[#5B625F] mt-1 leading-relaxed">
                  Link your real Telegram username and tell us your name before continuing.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-[#FDF2EF] border border-[#C4552D]/25 text-[#9B3B1A] text-xs font-medium">
              Must use your real Telegram username. Fake or invalid Telegram usernames will result in a permanent ban.
            </div>

            {tgError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                {tgError}
              </div>
            )}

            <form onSubmit={handleSaveTelegram} className="space-y-3">
              {/* Name field */}
              <div>
                <label className="block text-[11px] font-semibold text-[#111413] mb-1.5">
                  Your Name <span className="text-[#C4552D]">*</span>
                </label>
                <div className="flex items-center rounded-full bg-white border border-[#E4E0D3] focus-within:border-[#18422B] focus-within:ring-2 focus-within:ring-[#18422B]/15">
                  <input
                    type="text"
                    required
                    autoFocus
                    disabled={tgSaving}
                    value={nameInput}
                    onChange={(e) => {
                      setNameInput(e.target.value);
                      setTgError(null);
                    }}
                    placeholder="Your real name"
                    className="w-full h-11 bg-transparent px-4 text-xs font-medium text-[#111413] placeholder:text-[#9AA39F] focus:outline-none"
                  />
                </div>
              </div>

              {/* Telegram Username field */}
              <div>
                <label className="block text-[11px] font-semibold text-[#111413] mb-1.5">
                  Telegram Username <span className="text-[#C4552D]">*</span>
                </label>
                <div className="flex items-center rounded-full bg-white border border-[#E4E0D3] focus-within:border-[#18422B] focus-within:ring-2 focus-within:ring-[#18422B]/15">
                  <span className="text-xs font-bold text-[#5B625F] ml-4">@</span>
                  <input
                    type="text"
                    required
                    disabled={tgSaving}
                    value={tgInput}
                    onChange={(e) => {
                      setTgInput(e.target.value.replace(/^@+/, "").replace(/\s+/g, ""));
                      setTgError(null);
                    }}
                    placeholder="your_real_telegram"
                    className="w-full h-11 bg-transparent px-2 pr-4 text-xs font-medium text-[#111413] placeholder:text-[#9AA39F] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={tgSaving}
                className="w-full h-11 rounded-full bg-[#111413] hover:bg-[#1B201E] text-[#D4F04F] text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {tgSaving ? "Saving..." : "Save Profile & Continue"}
              </button>

              <button
                type="button"
                disabled={tgSaving}
                onClick={handleSkipTelegram}
                className="w-full h-9 text-xs font-medium text-[#5B625F] hover:text-[#111413] transition-colors cursor-pointer"
              >
                Not now — I&apos;ll add this later
              </button>
              <p className="text-[11px] text-center text-[#5B625F]/80">
                You can skip for now and add it anytime in Settings.
              </p>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
