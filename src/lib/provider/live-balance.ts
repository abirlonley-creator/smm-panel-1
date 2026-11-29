import { prisma } from "@/lib/prisma";
import { decryptApiKey } from "@/lib/security/crypto";
import { StandardSMMv2Provider } from "@/lib/provider/adapter";

export interface ProviderBalanceCheckConn {
  id: string;
  name: string;
  apiUrl: string;
  apiKeyEncrypted: string | null;
  isMock: boolean;
  balance: number | null;
  currency?: string | null;
}

/**
 * Estimates the minimum required provider balance in the provider's own currency.
 * User order costs are in INR; if the provider uses USD/EUR/GBP, convert conservatively
 * so a $5 USD balance is never falsely compared against a ₹50 INR order total.
 */
export function normalizeNeededCostForProviderCurrency(
  neededCostInr: number,
  providerCurrency?: string | null
): number {
  const code = (providerCurrency || "INR").trim().toUpperCase();
  if (code === "USD" || code === "EUR" || code === "GBP") {
    return Number((neededCostInr / 95).toFixed(4));
  }
  return neededCostInr;
}

/**
 * If a real provider's cached DB balance looks depleted (<= 0 or < neededCost),
 * query the live upstream provider API before blocking a customer order, and
 * persist the refreshed balance back to UserProviderConnection.
 */
export async function refreshProviderBalanceIfLow(
  conn: ProviderBalanceCheckConn | null | undefined,
  neededCost: number,
  alreadyInProviderCurrency = false
): Promise<number | null> {
  if (!conn) return null;
  if (conn.isMock) return conn.balance;

  const cached = typeof conn.balance === "number" ? conn.balance : null;
  const needed = alreadyInProviderCurrency
    ? neededCost
    : normalizeNeededCostForProviderCurrency(neededCost, conn.currency);
  if (cached !== null && cached > 0 && cached >= needed) {
    return cached;
  }

  const rawKey = conn.apiKeyEncrypted ? decryptApiKey(conn.apiKeyEncrypted) : "";
  if (!rawKey) return cached;

  try {
    const adapter = new StandardSMMv2Provider(conn.apiUrl, rawKey);
    const live = await Promise.race([
      adapter.getBalance(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Live balance check timeout")), 4500)
      ),
    ]);

    if (typeof live?.balance === "number" && Number.isFinite(live.balance)) {
      conn.balance = live.balance;
      if (live.currency) {
        conn.currency = live.currency;
      }
      await prisma.userProviderConnection
        .update({
          where: { id: conn.id },
          data: {
            balance: live.balance,
            ...(live.currency ? { currency: live.currency } : {}),
            lastSyncAt: new Date(),
          },
        })
        .catch(() => {});
      return live.balance;
    }
  } catch (err) {
    console.warn(`[LIVE_BALANCE_REFRESH] Failed for ${conn.name}:`, err);
  }

  return cached;
}

export function isProviderBalanceInsufficient(
  conn: ProviderBalanceCheckConn | null | undefined,
  neededCost: number,
  alreadyInProviderCurrency = false
): boolean {
  if (!conn || conn.isMock) return false;
  if (conn.balance === null || typeof conn.balance !== "number") return false;
  const needed = alreadyInProviderCurrency
    ? neededCost
    : normalizeNeededCostForProviderCurrency(neededCost, conn.currency);
  return conn.balance <= 0 || conn.balance < needed;
}
