import { prisma } from "@/lib/prisma";

const CONFIG_KEY = "WHATS_NEW_UPDATE_CARD";

export interface WhatsNewItem {
  id: string;
  title: string;
  description: string;
  sectionLabel?: string;
  sectionHref?: string;
}

export type WhatsNewEmoji = "none" | "lmao" | "cool";

export interface WhatsNewCardConfig {
  enabled: boolean;
  version: string;
  emojiAnimation?: WhatsNewEmoji;
  badge: string;
  heading: string;
  summary: string;
  ctaLabel: string;
  items: WhatsNewItem[];
  updatedAt: string;
  updatedBy?: string;
}

export const DEFAULT_WHATS_NEW_CONFIG: WhatsNewCardConfig = {
  enabled: false,
  version: "v1",
  emojiAnimation: "cool",
  badge: "NEW UPDATE",
  heading: "What's New on AuraSMM",
  summary: "We've upgraded our delivery engine and UI for smoother, more organic campaigns.",
  ctaLabel: "Got it, Continue",
  items: [
    {
      id: "item-1",
      title: "Delivery Curve & Peak Hours Studio",
      description: "Control Day/Night pacing, peak BD hours, and choose from 12 growth curve presets.",
      sectionLabel: "Open Engagement",
      sectionHref: "/engagement",
    },
    {
      id: "item-2",
      title: "Instant Crypto & Binance Pay Deposits",
      description: "Automatic TxID and Order ID verification with instant wallet credit.",
      sectionLabel: "Open Add Funds",
      sectionHref: "/wallet",
    },
  ],
  updatedAt: new Date().toISOString(),
};

export async function getWhatsNewConfig(): Promise<WhatsNewCardConfig> {
  try {
    const row = await prisma.auditLog.findFirst({
      where: { action: CONFIG_KEY },
      orderBy: { createdAt: "desc" },
    });
    if (!row?.details) return DEFAULT_WHATS_NEW_CONFIG;
    const parsed = JSON.parse(row.details);
    return {
      ...DEFAULT_WHATS_NEW_CONFIG,
      ...parsed,
      items: Array.isArray(parsed.items) ? parsed.items : DEFAULT_WHATS_NEW_CONFIG.items,
    };
  } catch {
    return DEFAULT_WHATS_NEW_CONFIG;
  }
}

export async function setWhatsNewConfig(
  input: Partial<WhatsNewCardConfig> & { bumpVersion?: boolean },
  updatedBy = "admin"
): Promise<WhatsNewCardConfig> {
  const current = await getWhatsNewConfig();
  const next: WhatsNewCardConfig = {
    enabled: typeof input.enabled === "boolean" ? input.enabled : current.enabled,
    version: input.bumpVersion
      ? `v_${Date.now()}`
      : typeof input.version === "string" && input.version.trim()
        ? input.version.trim()
        : current.version,
    emojiAnimation:
      input.emojiAnimation === "lmao" || input.emojiAnimation === "cool" || input.emojiAnimation === "none"
        ? input.emojiAnimation
        : current.emojiAnimation || "cool",
    badge: typeof input.badge === "string" ? input.badge.trim() : current.badge,
    heading: typeof input.heading === "string" ? input.heading.trim() : current.heading,
    summary: typeof input.summary === "string" ? input.summary.trim() : current.summary,
    ctaLabel: typeof input.ctaLabel === "string" && input.ctaLabel.trim() ? input.ctaLabel.trim() : current.ctaLabel,
    items: Array.isArray(input.items)
      ? input.items
          .filter((i) => i && (i.title?.trim() || i.description?.trim()))
          .map((i, idx) => ({
            id: i.id || `item-${idx + 1}`,
            title: String(i.title || "").trim(),
            description: String(i.description || "").trim(),
            sectionLabel: i.sectionLabel ? String(i.sectionLabel).trim() : "",
            sectionHref: i.sectionHref ? String(i.sectionHref).trim() : "",
          }))
      : current.items,
    updatedAt: new Date().toISOString(),
    updatedBy,
  };

  await prisma.auditLog.create({
    data: {
      actor: updatedBy,
      action: CONFIG_KEY,
      details: JSON.stringify(next),
    },
  });

  return next;
}
