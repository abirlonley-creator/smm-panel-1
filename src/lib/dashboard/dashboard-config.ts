import { prisma } from "@/lib/prisma";

export interface DashboardConfig {
  enabledServiceIds: string[];
  profitPercent: number;
  eurToInrRate: number;
  usdToInrRate: number;
  gbpToInrRate: number;
}

export const DEFAULT_DASHBOARD_CONFIG: DashboardConfig = {
  enabledServiceIds: [],
  profitPercent: 25,
  eurToInrRate: 90,
  usdToInrRate: 85,
  gbpToInrRate: 108,
};

const SETTING_KEY = "dashboard_service_config";
let cachedDashboardConfig: { value: DashboardConfig; expiresAt: number } | null = null;
const DASHBOARD_CACHE_TTL_MS = 30_000;

export async function getDashboardConfig(force = false): Promise<DashboardConfig> {
  if (!force && cachedDashboardConfig && Date.now() < cachedDashboardConfig.expiresAt) {
    return cachedDashboardConfig.value;
  }
  try {
    const row = await prisma.systemSetting.findUnique({
      where: { key: SETTING_KEY },
    });
    if (!row?.value) {
      const def = { ...DEFAULT_DASHBOARD_CONFIG };
      cachedDashboardConfig = { value: def, expiresAt: Date.now() + DASHBOARD_CACHE_TTL_MS };
      return def;
    }
    const parsed = JSON.parse(row.value);
    const result: DashboardConfig = {
      enabledServiceIds: Array.isArray(parsed.enabledServiceIds)
        ? parsed.enabledServiceIds.filter((id: unknown) => typeof id === "string")
        : [],
      profitPercent:
        typeof parsed.profitPercent === "number" && Number.isFinite(parsed.profitPercent)
          ? Math.max(0, parsed.profitPercent)
          : DEFAULT_DASHBOARD_CONFIG.profitPercent,
      eurToInrRate:
        typeof parsed.eurToInrRate === "number" && Number.isFinite(parsed.eurToInrRate) && parsed.eurToInrRate > 0
          ? parsed.eurToInrRate
          : DEFAULT_DASHBOARD_CONFIG.eurToInrRate,
      usdToInrRate:
        typeof parsed.usdToInrRate === "number" && Number.isFinite(parsed.usdToInrRate) && parsed.usdToInrRate > 0
          ? parsed.usdToInrRate
          : DEFAULT_DASHBOARD_CONFIG.usdToInrRate,
      gbpToInrRate:
        typeof parsed.gbpToInrRate === "number" && Number.isFinite(parsed.gbpToInrRate) && parsed.gbpToInrRate > 0
          ? parsed.gbpToInrRate
          : DEFAULT_DASHBOARD_CONFIG.gbpToInrRate,
    };
    cachedDashboardConfig = { value: result, expiresAt: Date.now() + DASHBOARD_CACHE_TTL_MS };
    return result;
  } catch {
    return { ...DEFAULT_DASHBOARD_CONFIG };
  }
}

export async function saveDashboardConfig(config: Partial<DashboardConfig>): Promise<DashboardConfig> {
  const current = await getDashboardConfig();
  const next: DashboardConfig = {
    enabledServiceIds: Array.isArray(config.enabledServiceIds)
      ? Array.from(new Set(config.enabledServiceIds.filter((id) => typeof id === "string" && id.trim().length > 0)))
      : current.enabledServiceIds,
    profitPercent:
      typeof config.profitPercent === "number" && Number.isFinite(config.profitPercent)
        ? Math.max(0, config.profitPercent)
        : current.profitPercent,
    eurToInrRate:
      typeof config.eurToInrRate === "number" && Number.isFinite(config.eurToInrRate) && config.eurToInrRate > 0
        ? config.eurToInrRate
        : current.eurToInrRate,
    usdToInrRate:
      typeof config.usdToInrRate === "number" && Number.isFinite(config.usdToInrRate) && config.usdToInrRate > 0
        ? config.usdToInrRate
        : current.usdToInrRate,
    gbpToInrRate:
      typeof config.gbpToInrRate === "number" && Number.isFinite(config.gbpToInrRate) && config.gbpToInrRate > 0
        ? config.gbpToInrRate
        : current.gbpToInrRate,
  };

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "SystemSetting" (
      "key" TEXT NOT NULL PRIMARY KEY,
      "value" TEXT NOT NULL,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await prisma.systemSetting.upsert({
    where: { key: SETTING_KEY },
    update: { value: JSON.stringify(next) },
    create: { key: SETTING_KEY, value: JSON.stringify(next) },
  });

  cachedDashboardConfig = { value: next, expiresAt: Date.now() + DASHBOARD_CACHE_TTL_MS };
  return next;
}

/**
 * Converts a provider's raw ratePer1000 (which may be in EUR, USD, GBP, or INR)
 * into INR and applies the admin's configured profit percentage.
 */
export function computeUserRatePer1000Inr(
  rawRatePer1000: number,
  providerCurrency: string | null | undefined,
  config: DashboardConfig
): number {
  const code = (providerCurrency || "INR").trim().toUpperCase();
  let inrBase = rawRatePer1000;
  if (code === "EUR") {
    inrBase = rawRatePer1000 * (config.eurToInrRate || DEFAULT_DASHBOARD_CONFIG.eurToInrRate);
  } else if (code === "USD") {
    inrBase = rawRatePer1000 * (config.usdToInrRate || DEFAULT_DASHBOARD_CONFIG.usdToInrRate);
  } else if (code === "GBP") {
    inrBase = rawRatePer1000 * (config.gbpToInrRate || DEFAULT_DASHBOARD_CONFIG.gbpToInrRate);
  }
  const multiplier = 1 + Math.max(0, config.profitPercent || 0) / 100;
  return Number((inrBase * multiplier).toFixed(4));
}
