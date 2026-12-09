"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, CheckCircle2, Sparkles, X } from "lucide-react";
import type { WhatsNewCardConfig } from "@/lib/updates/update-card-service";

export function WhatsNewCardPreview({
  config,
  onAccept,
  onNavigate,
  isPreview = false,
}: {
  config: WhatsNewCardConfig;
  onAccept?: () => void;
  onNavigate?: () => void;
  isPreview?: boolean;
}) {
  return (
    <div className="w-full max-w-lg rounded-3xl bg-white/95 backdrop-blur-xl border border-white/80 ring-1 ring-[#111413]/10 shadow-[0_28px_70px_-18px_rgba(17,20,19,0.35)] overflow-hidden">
      {/* Dark-Ink Header */}
      <div className="relative bg-[#111413] text-white px-6 py-5 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 w-40 h-40 rounded-full bg-[#D4F04F]/20 blur-2xl"
        />
        <div className="relative flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            {config.emojiAnimation && config.emojiAnimation !== "none" && (
              <motion.div
                animate={{
                  y: [0, -6, 0],
                  rotate: config.emojiAnimation === "lmao" ? [-4, 4, -4] : [-2, 2, -2],
                  scale: [1, 1.05, 1],
                }}
                transition={{
                  duration: config.emojiAnimation === "lmao" ? 1.4 : 2.2,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="w-16 h-16 mb-2 rounded-2xl bg-white/10 border border-white/15 p-1.5 flex items-center justify-center shadow-sm"
              >
                <img
                  src={
                    config.emojiAnimation === "lmao"
                      ? "/updates/lmao.svg"
                      : "/updates/cool-emoji.svg"
                  }
                  alt={config.emojiAnimation === "lmao" ? "LMAO" : "Cool"}
                  className="w-full h-full object-contain"
                />
              </motion.div>
            )}
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#D4F04F] text-[#111413] text-[10px] font-black uppercase tracking-wider">
              <Sparkles className="w-3 h-3" />
              {config.badge || "NEW UPDATE"}
            </span>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white">
              {config.heading || "What's New"}
            </h2>
            {config.summary && (
              <p className="text-xs text-white/70 leading-relaxed">{config.summary}</p>
            )}
          </div>
          {!isPreview && onAccept && (
            <button
              type="button"
              onClick={onAccept}
              aria-label="Close update"
              className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Highlights List */}
      <div className="p-5 sm:p-6 space-y-3 max-h-[55vh] overflow-y-auto">
        {config.items.length === 0 ? (
          <p className="text-xs text-[#5B625F] text-center py-4">
            Add update highlights in the editor to preview them here.
          </p>
        ) : (
          config.items.map((item, idx) => (
            <div
              key={item.id || idx}
              className="p-3.5 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3] space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#111413] text-[#D4F04F] text-[10px] font-black flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <h3 className="text-xs sm:text-sm font-bold text-[#111413]">
                    {item.title || "Feature Update"}
                  </h3>
                </div>
                {item.sectionHref && (
                  <Link
                    href={item.sectionHref}
                    onClick={() => {
                      if (!isPreview) onNavigate?.();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#111413] text-[#D4F04F] text-[10px] font-bold hover:opacity-90 shrink-0"
                  >
                    <span>{item.sectionLabel || "Open"}</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                )}
              </div>
              {item.description && (
                <p className="text-xs text-[#5B625F] leading-relaxed pl-7">
                  {item.description}
                </p>
              )}
            </div>
          ))
        )}
      </div>

      {/* Footer Accept CTA */}
      <div className="px-5 sm:px-6 pb-5 pt-2">
        <button
          type="button"
          onClick={isPreview ? undefined : onAccept}
          className="w-full py-3 rounded-2xl bg-[#111413] hover:bg-[#232826] text-[#D4F04F] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.985] cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{config.ctaLabel || "Got it, Continue"}</span>
        </button>
      </div>
    </div>
  );
}

export function WhatsNewModal() {
  const [config, setConfig] = useState<WhatsNewCardConfig | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/updates/latest", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!active || !data?.success || !data?.updateCard) return;
        const card = data.updateCard as WhatsNewCardConfig;
        if (!card.enabled) return;
        const ackKey = `aura_whats_new_ack_${card.version}`;
        if (typeof window !== "undefined" && window.localStorage.getItem(ackKey) === "1") {
          return;
        }
        setConfig(card);
        setOpen(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  function handleAccept() {
    if (config && typeof window !== "undefined") {
      try {
        window.localStorage.setItem(`aura_whats_new_ack_${config.version}`, "1");
      } catch {
        // ignore storage errors
      }
    }
    setOpen(false);
  }

  return (
    <AnimatePresence>
      {open && config && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 bg-[#111413]/55 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            className="w-full max-w-lg"
          >
            <WhatsNewCardPreview
              config={config}
              onAccept={handleAccept}
              onNavigate={handleAccept}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
