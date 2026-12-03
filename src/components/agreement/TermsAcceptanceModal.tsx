"use client";

import React, { useEffect, useState } from "react";
import { ShieldAlert, Check } from "lucide-react";

const STORAGE_PREFIX = "aurasmm_tos_accepted_v1";

export function TermsAcceptanceModal() {
  const [visible, setVisible] = useState(false);
  const [storageKey, setStorageKey] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    async function checkAcceptance() {
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        const data = await res.json();
        if (!active || !data?.authenticated || !data?.user?.id) return;

        const key = `${STORAGE_PREFIX}:${data.user.id}`;
        setStorageKey(key);
        const accepted = localStorage.getItem(key);
        if (accepted !== "true") {
          setVisible(true);
        }
      } catch {
        // ignore
      }
    }
    checkAcceptance();
    return () => {
      active = false;
    };
  }, []);

  function handleApprove() {
    if (!checked || !storageKey) return;
    try {
      localStorage.setItem(storageKey, "true");
    } catch {
      // ignore storage errors
    }
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-[#111413]/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white border border-[#E4E0D3] shadow-2xl overflow-hidden animate-fadeIn">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-[#E4E0D3] flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#111413] text-[#D4F04F] flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#111413] tracking-tight">
              Terms & Services Agreement
            </h2>
            <p className="text-xs text-[#5B625F]">
              Please review and accept before using AuraSMM.
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <div className="rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3] p-4 space-y-3 text-xs text-[#111413] leading-relaxed">
            <div className="flex items-start gap-2.5">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#111413] shrink-0" />
              <p>
                <strong>No 100% Content Rewards Guarantee:</strong> We do{" "}
                <strong>not</strong> guarantee 100% approval on Content Rewards,
                creator programs, or any third-party monetization campaigns.
              </p>
            </div>

            <div className="flex items-start gap-2.5">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#111413] shrink-0" />
              <p>
                <strong>No 100% Automation Guarantee:</strong> Automated
                engagement and botting services cannot guarantee 100% outcomes,
                retention, or platform acceptance.
              </p>
            </div>

            <div className="flex items-start gap-2.5">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#111413] shrink-0" />
              <p>
                <strong>Use at Your Own Risk:</strong> You acknowledge that
                automated engagement carries inherent risk. You use AuraSMM
                entirely at your own risk, and we are not liable for account
                actions, flags, or campaign rejections.
              </p>
            </div>
          </div>

          {/* Checkbox */}
          <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-[#E4E0D3] hover:border-[#111413]/40 bg-white cursor-pointer transition-colors select-none">
            <button
              type="button"
              role="checkbox"
              aria-checked={checked}
              onClick={() => setChecked(!checked)}
              className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                checked
                  ? "bg-[#111413] border-[#111413] text-[#D4F04F]"
                  : "bg-white border-[#C9C4B5]"
              }`}
            >
              {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
            </button>
            <span className="text-xs font-medium text-[#111413] leading-snug">
              I have read and accept the Terms &amp; Services, understand that
              Content Rewards approval and botting results are not 100%
              guaranteed, and agree to use this service at my own risk.
            </span>
          </label>

          {/* Approve button */}
          <button
            type="button"
            disabled={!checked}
            onClick={handleApprove}
            className="w-full py-3 rounded-xl bg-[#111413] text-white text-xs font-bold tracking-wide hover:bg-[#232826] active:scale-[0.99] transition-all disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            Approve &amp; Continue
          </button>
        </div>
      </div>
    </div>
  );
}
