"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Rocket, Save, Sparkles, Trash2 } from "lucide-react";
import { WhatsNewCardPreview } from "@/components/WhatsNewModal";
import {
  DEFAULT_WHATS_NEW_CONFIG,
  WhatsNewCardConfig,
  WhatsNewItem,
} from "@/lib/updates/update-card-service";

const SECTION_PRESETS = [
  { label: "None", href: "" },
  { label: "Open Engagement", href: "/engagement" },
  { label: "Open Add Funds", href: "/wallet" },
  { label: "Open New Order", href: "/order" },
  { label: "Open Orders", href: "/orders" },
  { label: "Open API Keys", href: "/api-key" },
  { label: "Open Services", href: "/services" },
];

export function AdminUpdateCardEditor() {
  const [config, setConfig] = useState<WhatsNewCardConfig>(DEFAULT_WHATS_NEW_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/update-card", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (data?.success && data.updateCard) {
          setConfig(data.updateCard);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function saveConfig(bumpVersion: boolean) {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/update-card", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...config,
          enabled: bumpVersion ? true : config.enabled,
          bumpVersion,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data?.error || "Failed to save update card");
      } else {
        setConfig(data.updateCard);
        toast.success(data.message || "Update card saved!");
      }
    } catch {
      toast.error("Network error while saving update card");
    } finally {
      setSaving(false);
    }
  }

  function addItem() {
    const newItem: WhatsNewItem = {
      id: `item-${Date.now()}`,
      title: "",
      description: "",
      sectionLabel: "",
      sectionHref: "",
    };
    setConfig((prev) => ({ ...prev, items: [...prev.items, newItem] }));
  }

  function updateItem(idx: number, patch: Partial<WhatsNewItem>) {
    setConfig((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    }));
  }

  function removeItem(idx: number) {
    setConfig((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }));
  }

  if (loading) {
    return (
      <div className="p-6 rounded-3xl bg-white border border-[#E4E0D3] flex items-center gap-2 text-xs text-[#5B625F]">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading What&apos;s New Update Card editor...</span>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl border border-[#E4E0D3] p-5 sm:p-6 shadow-sm space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E4E0D3]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#111413] text-[#D4F04F] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#111413]">
              What&apos;s New Update Card (1-Time User Popup)
            </h3>
            <p className="text-xs text-[#5B625F]">
              Automatically shows once per user when they open the website. Current version:{" "}
              <code className="font-mono font-bold text-[#111413]">{config.version}</code>
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => setConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
            className="w-4 h-4 accent-[#111413] cursor-pointer"
          />
          <span className="text-xs font-bold text-[#111413]">
            {config.enabled ? "Active" : "Disabled"}
          </span>
        </label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Form Editor */}
        <div className="lg:col-span-7 space-y-4">
          {/* Emoji Animation Selector */}
          <div>
            <label className="text-[11px] font-bold text-[#5B625F] block mb-1.5">
              Top Looping Animation
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "cool", label: "Cool Emoji", src: "/updates/cool-emoji.svg" },
                { id: "lmao", label: "LMAO", src: "/updates/lmao.svg" },
                { id: "none", label: "None", src: null },
              ].map((opt) => {
                const active = (config.emojiAnimation || "cool") === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setConfig((p) => ({ ...p, emojiAnimation: opt.id as any }))}
                    className={`p-2.5 rounded-xl border flex items-center gap-2.5 text-left transition-all cursor-pointer ${
                      active
                        ? "bg-[#111413] border-[#111413] text-[#D4F04F]"
                        : "bg-[#FAF9F5] border-[#E4E0D3] text-[#111413] hover:border-[#111413]/35"
                    }`}
                  >
                    {opt.src ? (
                      <img src={opt.src} alt={opt.label} className="w-7 h-7 object-contain shrink-0" />
                    ) : (
                      <span className="w-7 h-7 rounded-lg bg-white/10 border border-current/20 flex items-center justify-center text-[10px] font-bold shrink-0">
                        —
                      </span>
                    )}
                    <span className="text-xs font-bold">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-[#5B625F] block mb-1">Badge</label>
              <input
                type="text"
                value={config.badge}
                onChange={(e) => setConfig((p) => ({ ...p, badge: e.target.value }))}
                placeholder="NEW UPDATE"
                className="w-full px-3 py-2 rounded-xl border border-[#E4E0D3] bg-[#FAF9F5] text-xs font-bold text-[#111413] outline-none focus:border-[#111413]"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-[#5B625F] block mb-1">
                Accept Button Label
              </label>
              <input
                type="text"
                value={config.ctaLabel}
                onChange={(e) => setConfig((p) => ({ ...p, ctaLabel: e.target.value }))}
                placeholder="Got it, Continue"
                className="w-full px-3 py-2 rounded-xl border border-[#E4E0D3] bg-[#FAF9F5] text-xs font-bold text-[#111413] outline-none focus:border-[#111413]"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-[#5B625F] block mb-1">
              Heading / Title
            </label>
            <input
              type="text"
              value={config.heading}
              onChange={(e) => setConfig((p) => ({ ...p, heading: e.target.value }))}
              placeholder="What's New on AuraSMM"
              className="w-full px-3 py-2 rounded-xl border border-[#E4E0D3] bg-[#FAF9F5] text-sm font-bold text-[#111413] outline-none focus:border-[#111413]"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-[#5B625F] block mb-1">Summary</label>
            <textarea
              rows={2}
              value={config.summary}
              onChange={(e) => setConfig((p) => ({ ...p, summary: e.target.value }))}
              placeholder="Brief overview of what's new..."
              className="w-full px-3 py-2 rounded-xl border border-[#E4E0D3] bg-[#FAF9F5] text-xs text-[#111413] outline-none focus:border-[#111413]"
            />
          </div>

          {/* Highlights Builder */}
          <div className="space-y-2.5 pt-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#111413]">
                Update Highlights ({config.items.length})
              </span>
              <button
                type="button"
                onClick={addItem}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#111413] text-[#D4F04F] text-[11px] font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Highlight</span>
              </button>
            </div>

            {config.items.map((item, idx) => (
              <div
                key={item.id || idx}
                className="p-3.5 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#5B625F]">
                    Highlight #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                    title="Remove highlight"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <input
                  type="text"
                  value={item.title}
                  onChange={(e) => updateItem(idx, { title: e.target.value })}
                  placeholder="Heading line (e.g. Delivery Curve Studio)"
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E0D3] bg-white text-xs font-bold text-[#111413] outline-none focus:border-[#111413]"
                />

                <textarea
                  rows={2}
                  value={item.description}
                  onChange={(e) => updateItem(idx, { description: e.target.value })}
                  placeholder="Describe what was added..."
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E0D3] bg-white text-xs text-[#111413] outline-none focus:border-[#111413]"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={item.sectionHref || ""}
                    onChange={(e) => {
                      const found = SECTION_PRESETS.find((s) => s.href === e.target.value);
                      updateItem(idx, {
                        sectionHref: e.target.value,
                        sectionLabel: found && found.href ? found.label : "",
                      });
                    }}
                    className="px-3 py-2 rounded-xl border border-[#E4E0D3] bg-white text-xs font-semibold text-[#111413] outline-none"
                  >
                    {SECTION_PRESETS.map((s) => (
                      <option key={s.label} value={s.href}>
                        Link: {s.label}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    value={item.sectionLabel || ""}
                    onChange={(e) => updateItem(idx, { sectionLabel: e.target.value })}
                    placeholder="Button label (optional)"
                    className="px-3 py-2 rounded-xl border border-[#E4E0D3] bg-white text-xs text-[#111413] outline-none focus:border-[#111413]"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => saveConfig(true)}
              className="px-4 py-2.5 rounded-xl bg-[#111413] hover:bg-[#232826] text-[#D4F04F] text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Rocket className="w-3.5 h-3.5" />}
              <span>Publish New Update (Show to all users once)</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => saveConfig(false)}
              className="px-4 py-2.5 rounded-xl border border-[#E4E0D3] bg-[#FAF9F5] hover:bg-[#F3F0E6] text-[#111413] text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Changes</span>
            </button>
          </div>
        </div>

        {/* Right: Embedded Live Preview */}
        <div className="lg:col-span-5 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B625F]">
            Live User Preview
          </div>
          <div className="p-4 rounded-3xl bg-[#111413]/5 border border-[#E4E0D3] flex justify-center">
            <WhatsNewCardPreview config={config} isPreview />
          </div>
        </div>
      </div>
    </div>
  );
}
