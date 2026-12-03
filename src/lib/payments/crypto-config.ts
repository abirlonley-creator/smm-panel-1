import { getBinanceCapitalConfig } from "./binance-spot";

export type SupportedCoin = "USDT" | "USDC";
export type NetworkFamily = "TRC20" | "BEP20" | "ERC20" | "SOL" | "POLYGON" | "ARBITRUM";

export interface CryptoNetworkConfig {
  coin: SupportedCoin;
  networkKey: NetworkFamily;
  displayName: string;
  /** Resolved dynamically from Binance /sapi/v1/capital/config/getall */
  binanceNetworkCode: string | null;
  candidateCodes: string[];
  txidFormat: "TRON" | "EVM" | "SOLANA";
  address: string;
  memo: string | null;
  minUsd: number;
  maxUsd: number;
  confirmationsNote: string;
  enabled: boolean;
  disabledReason?: string;
}

export interface CryptoPublicConfig {
  usdToInrRate: number;
  invoiceExpiryMinutes: number;
  networks: Array<{
    coin: SupportedCoin;
    networkKey: NetworkFamily;
    networkCode: string;
    displayName: string;
    txidFormat: "TRON" | "EVM" | "SOLANA";
    minUsd: number;
    maxUsd: number;
    confirmationsNote: string;
    hasMemo: boolean;
    enabled: boolean;
  }>;
}

const PLACEHOLDER_PREFIX = "REPLACE_WITH_YOUR_";

function cleanEnv(name: string): string {
  return (process.env[name] || "").trim().replace(/^["']|["']$/g, "").trim();
}

function isRealAddress(addr: string): boolean {
  return addr.length >= 20 && !addr.startsWith(PLACEHOLDER_PREFIX);
}

export function getCryptoUsdToInrRate(): number {
  const n = Number(cleanEnv("CRYPTO_USD_TO_INR_RATE") || cleanEnv("BINANCE_USDT_INR_RATE") || "90");
  return Number.isFinite(n) && n > 0 ? n : 90;
}

interface RawNetworkTemplate {
  coin: SupportedCoin;
  networkKey: NetworkFamily;
  displayName: string;
  candidateCodes: string[];
  txidFormat: "TRON" | "EVM" | "SOLANA";
  addressEnv: string;
  memoEnv?: string;
  minUsd: number;
  maxUsd: number;
  confirmationsNote: string;
}

const RAW_NETWORK_TEMPLATES: RawNetworkTemplate[] = [
  // USDT Networks
  {
    coin: "USDT",
    networkKey: "TRC20",
    displayName: "TRON (TRC20)",
    candidateCodes: ["TRX", "TRC20"],
    txidFormat: "TRON",
    addressEnv: "CRYPTO_DEPOSIT_USDT_TRC20_ADDRESS",
    minUsd: 5,
    maxUsd: 5000,
    confirmationsNote: "1 confirmation (~1–2 min)",
  },
  {
    coin: "USDT",
    networkKey: "BEP20",
    displayName: "BNB Smart Chain (BEP20)",
    candidateCodes: ["BSC", "BEP20"],
    txidFormat: "EVM",
    addressEnv: "CRYPTO_DEPOSIT_USDT_BEP20_ADDRESS",
    minUsd: 5,
    maxUsd: 5000,
    confirmationsNote: "15 confirmations (~1 min)",
  },
  {
    coin: "USDT",
    networkKey: "ERC20",
    displayName: "Ethereum (ERC20)",
    candidateCodes: ["ETH", "ERC20"],
    txidFormat: "EVM",
    addressEnv: "CRYPTO_DEPOSIT_USDT_ERC20_ADDRESS",
    minUsd: 20,
    maxUsd: 10000,
    confirmationsNote: "12 confirmations (~3 min)",
  },
  {
    coin: "USDT",
    networkKey: "SOL",
    displayName: "Solana (SOL)",
    candidateCodes: ["SOL", "SOLANA"],
    txidFormat: "SOLANA",
    addressEnv: "CRYPTO_DEPOSIT_USDT_SOL_ADDRESS",
    minUsd: 5,
    maxUsd: 5000,
    confirmationsNote: "1 confirmation (~30 sec)",
  },
  {
    coin: "USDT",
    networkKey: "POLYGON",
    displayName: "Polygon",
    candidateCodes: ["MATIC", "POL", "POLYGON"],
    txidFormat: "EVM",
    addressEnv: "CRYPTO_DEPOSIT_USDT_POLYGON_ADDRESS",
    minUsd: 5,
    maxUsd: 5000,
    confirmationsNote: "128 confirmations (~4–5 min)",
  },
  {
    coin: "USDT",
    networkKey: "ARBITRUM",
    displayName: "Arbitrum One",
    candidateCodes: ["ARBITRUM", "ARB", "ARBITRUMONE"],
    txidFormat: "EVM",
    addressEnv: "CRYPTO_DEPOSIT_USDT_ARBITRUM_ADDRESS",
    minUsd: 5,
    maxUsd: 5000,
    confirmationsNote: "64 confirmations (~1–2 min)",
  },
  // USDC Networks
  {
    coin: "USDC",
    networkKey: "BEP20",
    displayName: "BNB Smart Chain (BEP20)",
    candidateCodes: ["BSC", "BEP20"],
    txidFormat: "EVM",
    addressEnv: "CRYPTO_DEPOSIT_USDC_BEP20_ADDRESS",
    minUsd: 5,
    maxUsd: 5000,
    confirmationsNote: "15 confirmations (~1 min)",
  },
  {
    coin: "USDC",
    networkKey: "ERC20",
    displayName: "Ethereum (ERC20)",
    candidateCodes: ["ETH", "ERC20"],
    txidFormat: "EVM",
    addressEnv: "CRYPTO_DEPOSIT_USDC_ERC20_ADDRESS",
    minUsd: 20,
    maxUsd: 10000,
    confirmationsNote: "12 confirmations (~3 min)",
  },
  {
    coin: "USDC",
    networkKey: "SOL",
    displayName: "Solana (SOL)",
    candidateCodes: ["SOL", "SOLANA"],
    txidFormat: "SOLANA",
    addressEnv: "CRYPTO_DEPOSIT_USDC_SOL_ADDRESS",
    minUsd: 5,
    maxUsd: 5000,
    confirmationsNote: "1 confirmation (~30 sec)",
  },
  {
    coin: "USDC",
    networkKey: "POLYGON",
    displayName: "Polygon",
    candidateCodes: ["MATIC", "POL", "POLYGON"],
    txidFormat: "EVM",
    addressEnv: "CRYPTO_DEPOSIT_USDC_POLYGON_ADDRESS",
    minUsd: 5,
    maxUsd: 5000,
    confirmationsNote: "128 confirmations (~4–5 min)",
  },
  {
    coin: "USDC",
    networkKey: "ARBITRUM",
    displayName: "Arbitrum One",
    candidateCodes: ["ARBITRUM", "ARB", "ARBITRUMONE"],
    txidFormat: "EVM",
    addressEnv: "CRYPTO_DEPOSIT_USDC_ARBITRUM_ADDRESS",
    minUsd: 5,
    maxUsd: 5000,
    confirmationsNote: "64 confirmations (~1–2 min)",
  },
];

let testNetworksOverride: CryptoNetworkConfig[] | null = null;
export function setCryptoNetworksForTests(networks: CryptoNetworkConfig[] | null) {
  testNetworksOverride = networks;
}

/**
 * Resolves all configured coin+network entries against Binance's live
 * /sapi/v1/capital/config/getall network codes. Any network not returned
 * by Binance (or with depositEnable=false) is automatically disabled.
 */
export async function getResolvedCryptoNetworks(): Promise<CryptoNetworkConfig[]> {
  if (testNetworksOverride) {
    return testNetworksOverride;
  }

  let capitalCoins: Awaited<ReturnType<typeof getBinanceCapitalConfig>> = [];
  let binanceReachable = true;
  try {
    capitalCoins = await getBinanceCapitalConfig();
  } catch {
    binanceReachable = false;
  }

  return RAW_NETWORK_TEMPLATES.map((tpl) => {
    const address = cleanEnv(tpl.addressEnv);
    const memo = tpl.memoEnv ? cleanEnv(tpl.memoEnv) || null : null;

    const coinEntry = capitalCoins.find(
      (c) => String(c.coin).toUpperCase() === tpl.coin
    );
    const matchedNet = coinEntry?.networkList?.find((n) =>
      tpl.candidateCodes.includes(String(n.network).toUpperCase())
    );

    const hasAddress = isRealAddress(address);
    const binanceNetworkCode = matchedNet?.network ? String(matchedNet.network).toUpperCase() : null;
    const binanceDepositOk = Boolean(
      matchedNet && matchedNet.depositEnable !== false && coinEntry?.depositAllEnable !== false
    );

    let enabled = false;
    let disabledReason: string | undefined;

    if (!hasAddress) {
      disabledReason = "Deposit address not configured";
    } else if (!binanceReachable) {
      disabledReason = "Binance network config unavailable";
    } else if (!matchedNet || !binanceDepositOk) {
      disabledReason = "Network not enabled on Binance";
    } else {
      enabled = true;
    }

    return {
      coin: tpl.coin,
      networkKey: tpl.networkKey,
      displayName: tpl.displayName,
      binanceNetworkCode,
      candidateCodes: tpl.candidateCodes,
      txidFormat: tpl.txidFormat,
      address,
      memo,
      minUsd: tpl.minUsd,
      maxUsd: tpl.maxUsd,
      confirmationsNote: tpl.confirmationsNote,
      enabled,
      disabledReason,
    };
  });
}

export async function getPublicCryptoConfig(): Promise<CryptoPublicConfig> {
  const all = await getResolvedCryptoNetworks();
  return {
    usdToInrRate: getCryptoUsdToInrRate(),
    invoiceExpiryMinutes: 60,
    networks: all.map((n) => ({
      coin: n.coin,
      networkKey: n.networkKey,
      networkCode: n.binanceNetworkCode || n.networkKey,
      displayName: n.displayName,
      txidFormat: n.txidFormat,
      minUsd: n.minUsd,
      maxUsd: n.maxUsd,
      confirmationsNote: n.confirmationsNote,
      hasMemo: Boolean(n.memo),
      enabled: n.enabled,
    })),
  };
}

export async function findEnabledCryptoNetwork(
  coin: string,
  networkInput: string
): Promise<CryptoNetworkConfig | null> {
  const upperCoin = coin.trim().toUpperCase();
  const upperNet = networkInput.trim().toUpperCase();
  const all = await getResolvedCryptoNetworks();
  return (
    all.find(
      (n) =>
        n.enabled &&
        n.coin === upperCoin &&
        (n.networkKey === upperNet ||
          n.binanceNetworkCode === upperNet ||
          n.candidateCodes.includes(upperNet))
    ) || null
  );
}
