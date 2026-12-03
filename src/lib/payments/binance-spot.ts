import crypto from "crypto";
import { getBinanceApiCredentials } from "./binance-pay";

const BINANCE_API_HOSTS = [
  "https://api.binance.com",
  "https://api1.binance.com",
  "https://api2.binance.com",
  "https://api3.binance.com",
  "https://api-gcp.binance.com",
];

const RECV_WINDOW = 7500; // Within required 5000–10000 ms
const CLOCK_SYNC_TTL_MS = 5 * 60 * 1000;
const CAPITAL_CONFIG_TTL_MS = 15 * 60 * 1000;

export interface BinanceCapitalNetwork {
  network: string;
  coin: string;
  name?: string;
  depositEnable?: boolean;
  withdrawEnable?: boolean;
  minConfirm?: number;
  unLockConfirm?: number;
  sameAddress?: boolean;
}

export interface BinanceCapitalCoin {
  coin: string;
  depositAllEnable?: boolean;
  networkList: BinanceCapitalNetwork[];
}

export interface BinanceDepositRecord {
  id: string;
  amount: string;
  coin: string;
  network: string;
  status: number; // 0: pending, 6: credited cannot withdraw, 1: success, 7: wrong deposit, 8: waiting user confirm, 2: rejected
  address: string;
  addressTag?: string;
  txId: string;
  insertTime: number;
  transferType: number; // 1 for internal transfer, 0 for external
  confirmTimes?: string;
  unlockConfirm?: number;
  travelRuleStatus?: number;
}

export interface BinanceSpotAdapter {
  getServerTime(): Promise<number>;
  getCapitalConfig(): Promise<BinanceCapitalCoin[]>;
  getDepositHistory(params: {
    coin?: string;
    txId?: string;
    startTime?: number;
    endTime?: number;
    status?: number;
  }): Promise<BinanceDepositRecord[]>;
  getApiRestrictions(): Promise<{
    ipRestrict?: boolean;
    enableWithdrawals?: boolean;
    enableInternalTransfer?: boolean;
    enableSpotAndMarginTrading?: boolean;
    enableReading?: boolean;
    enableFutures?: boolean;
    enableMargin?: boolean;
  }>;
}

let customAdapter: BinanceSpotAdapter | null = null;
export function setBinanceSpotAdapterForTests(adapter: BinanceSpotAdapter | null) {
  customAdapter = adapter;
}

let clockOffsetMs = 0;
let lastClockSyncAt = 0;
let rateLimitedUntilMs = 0;
let cachedCapitalConfig: { coins: BinanceCapitalCoin[]; expiresAt: number } | null = null;
let startupCheckRan = false;

export function clearBinanceSpotCachesForTests() {
  clockOffsetMs = 0;
  lastClockSyncAt = 0;
  rateLimitedUntilMs = 0;
  cachedCapitalConfig = null;
  startupCheckRan = false;
}

export class BinanceApiRateLimitError extends Error {
  retryAfterMs: number;
  constructor(message: string, retryAfterMs = 60_000) {
    super(message);
    this.name = "BinanceApiRateLimitError";
    this.retryAfterMs = retryAfterMs;
  }
}

export class BinanceApiUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BinanceApiUnavailableError";
  }
}

async function fetchServerTimeFromBinance(): Promise<number> {
  let lastErr = "Binance /api/v3/time unreachable";
  for (const host of BINANCE_API_HOSTS) {
    try {
      const res = await fetch(`${host}/api/v3/time`, { cache: "no-store" });
      if (res.status === 429 || res.status === 418) {
        const retrySec = Number(res.headers.get("retry-after") || "60");
        rateLimitedUntilMs = Date.now() + retrySec * 1000;
        throw new BinanceApiRateLimitError(`Binance rate limited (${res.status})`, retrySec * 1000);
      }
      if (!res.ok) {
        lastErr = `HTTP ${res.status}`;
        continue;
      }
      const data = await res.json();
      if (typeof data?.serverTime === "number") {
        return data.serverTime;
      }
    } catch (err: any) {
      if (err instanceof BinanceApiRateLimitError) throw err;
      lastErr = err?.message || String(err);
    }
  }
  throw new BinanceApiUnavailableError(lastErr);
}

async function syncClockOffset(): Promise<number> {
  const now = Date.now();
  if (now - lastClockSyncAt < CLOCK_SYNC_TTL_MS) {
    return clockOffsetMs;
  }
  try {
    const t0 = Date.now();
    const serverTime = customAdapter ? await customAdapter.getServerTime() : await fetchServerTimeFromBinance();
    const t1 = Date.now();
    const localMid = Math.round((t0 + t1) / 2);
    clockOffsetMs = serverTime - localMid;
    lastClockSyncAt = Date.now();
  } catch (err) {
    if (err instanceof BinanceApiRateLimitError) throw err;
    // Keep existing offset if time sync fails transiently
  }
  return clockOffsetMs;
}

async function signedBinanceGet<T>(
  path: string,
  params: Record<string, string | number | undefined> = {}
): Promise<T> {
  if (Date.now() < rateLimitedUntilMs) {
    throw new BinanceApiRateLimitError(
      "Binance API backoff active",
      Math.max(5_000, rateLimitedUntilMs - Date.now())
    );
  }

  const creds = getBinanceApiCredentials();
  if (!creds) {
    throw new BinanceApiUnavailableError("BINANCE_CREDENTIALS_MISSING");
  }

  await syncClockOffset();

  const cleanParams: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      cleanParams[k] = v;
    }
  }
  cleanParams.recvWindow = RECV_WINDOW;
  cleanParams.timestamp = Date.now() + clockOffsetMs;

  const queryString = Object.entries(cleanParams)
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&");

  const signature = crypto
    .createHmac("sha256", creds.apiSecret)
    .update(queryString)
    .digest("hex");

  let lastError = `Binance ${path} unreachable`;

  for (const host of BINANCE_API_HOSTS) {
    try {
      const res = await fetch(`${host}${path}?${queryString}&signature=${signature}`, {
        method: "GET",
        headers: { "X-MBX-APIKEY": creds.apiKey },
        cache: "no-store",
      });

      if (res.status === 429 || res.status === 418) {
        const retrySec = Number(res.headers.get("retry-after") || "60");
        rateLimitedUntilMs = Date.now() + retrySec * 1000;
        throw new BinanceApiRateLimitError(`Binance rate limited (${res.status})`, retrySec * 1000);
      }

      const text = await res.text();
      if (!res.ok) {
        // -1021 timestamp outside recvWindow: force resync once
        if (text.includes("-1021")) {
          lastClockSyncAt = 0;
          await syncClockOffset();
        }
        lastError = `Binance HTTP ${res.status}: ${text.slice(0, 200)}`;
        if (text.includes("-1022") || text.includes("-2014") || text.includes("-2015")) {
          break;
        }
        continue;
      }

      return JSON.parse(text) as T;
    } catch (err: any) {
      if (err instanceof BinanceApiRateLimitError) throw err;
      lastError = err?.message || String(err);
    }
  }

  throw new BinanceApiUnavailableError(lastError);
}

/**
 * Startup security check: warns if the Binance API key has trading/withdrawal permissions
 * or lacks IP restriction. Never throws or blocks startup.
 */
export async function checkBinanceKeyPermissionsOnce(): Promise<void> {
  if (startupCheckRan) return;
  startupCheckRan = true;
  try {
    const info = customAdapter
      ? await customAdapter.getApiRestrictions()
      : await signedBinanceGet<any>("/sapi/v1/account/apiRestrictions");

    const extraPerms: string[] = [];
    if (info?.enableWithdrawals) extraPerms.push("enableWithdrawals");
    if (info?.enableInternalTransfer) extraPerms.push("enableInternalTransfer");
    if (info?.enableSpotAndMarginTrading) extraPerms.push("enableSpotAndMarginTrading");
    if (info?.enableFutures) extraPerms.push("enableFutures");
    if (info?.enableMargin) extraPerms.push("enableMargin");

    if (extraPerms.length > 0 || info?.ipRestrict === false) {
      console.warn(
        `[CRYPTO-SECURITY] Binance API key permission warning: extraPerms=[${extraPerms.join(
          ", "
        )}], ipRestrict=${String(info?.ipRestrict)}. Use a READ-ONLY, IP-whitelisted key.`
      );
    }
  } catch (err: any) {
    console.warn("[CRYPTO-SECURITY] Could not inspect Binance API key restrictions:", err?.message || err);
  }
}

/**
 * Fetches & caches Binance coin/network metadata from GET /sapi/v1/capital/config/getall.
 */
export async function getBinanceCapitalConfig(force = false): Promise<BinanceCapitalCoin[]> {
  if (!force && cachedCapitalConfig && Date.now() < cachedCapitalConfig.expiresAt) {
    return cachedCapitalConfig.coins;
  }

  void checkBinanceKeyPermissionsOnce();

  const coins = customAdapter
    ? await customAdapter.getCapitalConfig()
    : await signedBinanceGet<BinanceCapitalCoin[]>("/sapi/v1/capital/config/getall");

  if (Array.isArray(coins)) {
    cachedCapitalConfig = { coins, expiresAt: Date.now() + CAPITAL_CONFIG_TTL_MS };
    return coins;
  }
  return [];
}

/**
 * Queries GET /sapi/v1/capital/deposit/hisrec with coin, txId, and time window.
 */
export async function fetchBinanceDepositHistory(params: {
  coin?: string;
  txId?: string;
  startTime?: number;
  endTime?: number;
}): Promise<BinanceDepositRecord[]> {
  if (customAdapter) {
    return customAdapter.getDepositHistory(params);
  }
  const records = await signedBinanceGet<BinanceDepositRecord[]>(
    "/sapi/v1/capital/deposit/hisrec",
    {
      coin: params.coin,
      txId: params.txId,
      startTime: params.startTime,
      endTime: params.endTime,
    }
  );
  return Array.isArray(records) ? records : [];
}
