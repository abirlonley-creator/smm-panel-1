"use client";

import React, { useState, useEffect } from "react";
import { Send, Globe, ChevronRight, Users, ShieldCheck, Zap } from "lucide-react";

export function BeforeYouContinueModal() {
  const [accepted, setAccepted] = useState(true); // default true to prevent flash
  const [secondsLeft, setSecondsLeft] = useState(6);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const isAccepted = localStorage.getItem("aura_agreement_accepted") === "true";
      setAccepted(isAccepted);
    } catch {
      setAccepted(true);
    }
  }, []);

  useEffect(() => {
    if (accepted || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [accepted, secondsLeft]);

  function handleAccept() {
    if (secondsLeft > 0) return;
    setAccepted(true);
    try {
      localStorage.setItem("aura_agreement_accepted", "true");
    } catch {
      // ignore
    }
  }

  function handleClose() {
    if (typeof window !== "undefined") {
      try {
        window.close();
      } catch {}
      window.location.href = "https://google.com";
    }
  }

  if (accepted) return null;

  return (
    <div className="fixed inset-0 z-[120] bg-black text-white flex flex-col justify-between overflow-y-auto px-5 py-6 sm:py-8 font-sans animate-fadeIn select-none">
      <div className="max-w-md w-full mx-auto space-y-5">
        {/* Top Header / App Icon */}
        <div className="flex flex-col items-center text-center pt-2 sm:pt-4">
          <div className="w-16 h-16 rounded-2xl bg-[#171B19] border border-[#262E2A] flex items-center justify-center shadow-lg mb-3">
            <svg className="w-8 h-8 text-[#D4F04F]" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .58.04.85.12V9.42a6.34 6.34 0 0 0-.85-.06 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.75a8.18 8.18 0 0 0 4.77 1.52V6.82a4.85 4.85 0 0 1-1-.13z"/>
            </svg>
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
            AuraSMM
          </h1>
          <p className="text-xs text-[#9AA39F] mt-1 font-medium">
            Before you continue
          </p>
        </div>

        {/* User Agreement Card */}
        <div className="bg-[#171B19] border border-[#262E2A] rounded-2xl p-4 sm:p-5 space-y-2.5 text-xs text-[#E1E4DE]">
          <h2 className="text-sm font-bold text-white mb-1.5 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#D4F04F]" />
            <span>User Agreement</span>
          </h2>
          <ul className="space-y-2 leading-relaxed text-[11.5px] text-[#A6AEA8]">
            <li className="flex items-start gap-2">
              <span className="text-[#D4F04F] font-bold">•</span>
              <span>By continuing, you agree not to edit, reverse-engineer, or republish this software without author approval.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-[#D4F04F] font-bold">•</span>
              <span>This panel is provided as-is, for evaluation, viral optimization, and growth planning purposes only.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-[#D4F04F] font-bold">•</span>
              <span>You use this service at your own risk; the authors bear no responsibility for your account or external actions.</span>
            </li>
          </ul>
        </div>

        {/* Links Navigation Card */}
        <div className="bg-[#171B19] border border-[#262E2A] rounded-2xl divide-y divide-[#262E2A] overflow-hidden text-xs">
          <a
            href="https://smm-panel-1.vercel.app"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between p-3.5 hover:bg-[#1F2522] transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-emerald-500/15 flex items-center justify-center text-emerald-400">
                <Globe className="w-4 h-4" />
              </div>
              <div>
                <p className="font-bold text-white text-[12px]">Website</p>
                <p className="text-[10.5px] text-[#9AA39F]">smm-panel-1.vercel.app</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#5B625F]" />
          </a>

          <div className="flex items-center justify-between p-3.5 bg-[#141816]/70">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-[#F3F1EA]/10 flex items-center justify-center text-[#F3F1EA]">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <p className="font-bold text-white text-[12px]">Mod authors</p>
                <p className="text-[10.5px] text-[#9AA39F]">AuraSMM Engineering • abir90</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Buttons */}
      <div className="max-w-md w-full mx-auto space-y-3 pt-6 pb-2">
        <button
          type="button"
          disabled={secondsLeft > 0}
          onClick={handleAccept}
          className={`w-full h-12 rounded-full text-xs font-bold transition-all flex items-center justify-center ${
            secondsLeft > 0
              ? "bg-[#7A1C30]/50 text-white/50 cursor-not-allowed"
              : "bg-[#9E1B32] hover:bg-[#B3203A] text-white shadow-lg shadow-[#9E1B32]/30 cursor-pointer active:scale-[0.98]"
          }`}
        >
          {secondsLeft > 0 ? `Accept in ${secondsLeft}...` : "Accept & Continue"}
        </button>

        <button
          type="button"
          onClick={handleClose}
          className="w-full py-2 text-xs font-semibold text-[#8B938F] hover:text-white transition-colors text-center cursor-pointer"
        >
          Close app
        </button>
      </div>
    </div>
  );
}
