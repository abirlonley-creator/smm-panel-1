import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  BinanceApiRateLimitError,
  BinanceApiUnavailableError,
  BinanceDepositRecord,
  fetchBinanceDepositHistory,
} from "./binance-spot";
import {
  findEnabledCryptoNetwork,
  getCryptoUsdToInrRate,
  getResolvedCryptoNetworks,
} from "./crypto-config";

const INVOICE_EXPIRY_MINUTES = 60;
const MAX_OPEN_INVOICES_PER_USER = 3;
const MAX_INVOICES_PER_HOUR = 10;
const MAX_TXID_ATTEMPTS_10M = 10;
const MAX_FAILED_ATTEMPTS_PER_INVOICE = 5;

export interface TxidValidationResult {
  valid: boolean;
  normalized?: string;
  isInternalTransfer?: boolean;
  error?: string;
}

/**
 * Validates and normalizes TxID format per network family, plus Binance internal transfers.
 */
export function validateAndNormalizeTxid(
  rawTxid: string,
  txidFormat: "EVM" | "TRON" | "SOLANA"
): TxidValidationResult {
  const trimmed = String(rawTxid || "").trim();
  if (!trimmed) {
    return { valid: false, error: "Transaction ID (TxID) is required." };
  }

  // Binance internal off-chain transfers: "Off-chain transfer <id>"
  const internalMatch = trimmed.match(/^off-chain\s+transfer\s+(\d{5,30})$/i);
  if (internalMatch) {
    return {
      valid: true,
      normalized: `Off-chain transfer ${internalMatch[1]}`,
      isInternalTransfer: true,
    };
  }

  if (txidFormat === "EVM") {
    if (!/^0x[0-9a-fA-F]{64}$/.test(trimmed)) {
      return {
        valid: false,
        error: "Invalid EVM TxID. Must start with 0x followed by 64 hex characters.",
      };
    }
    return { valid: true, normalized: trimmed.toLowerCase() };
  }

  if (txidFormat === "TRON") {
    if (!/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      return {
        valid: false,
        error: "Invalid TRON TxID. Must be 64 hex characters (without 0x).",
      };
    }
    return { valid: true, normalized: trimmed.toLowerCase() };
  }

  // SOLANA: Base58, ~80-90 chars, case-sensitive
  if (!/^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(trimmed)) {
    return {
      valid: false,
      error: "Invalid Solana TxID. Must be 80–90 base58 characters.",
    };
  }
  return { valid: true, normalized: trimmed };
}

function parseConfirmations(confirmTimes?: string): number {
  if (!confirmTimes) return 0;
  const m = String(confirmTimes).match(/^(\d+)\s*\//);
  return m ? Number.parseInt(m[1], 10) || 0 : 0;
}

function normalizeAddress(addr: string, txidFormat: "EVM" | "TRON" | "SOLANA"): string {
  const trimmed = String(addr || "").trim();
  return txidFormat === "EVM" ? trimmed.toLowerCase() : trimmed;
}

function normalizeRecordTxid(txId: string, txidFormat: "EVM" | "TRON" | "SOLANA"): string {
  const trimmed = String(txId || "").trim();
  if (/^off-chain\s+transfer\s+/i.test(trimmed)) {
    return trimmed.replace(/^off-chain\s+transfer\s+/i, "Off-chain transfer ");
  }
  return txidFormat === "SOLANA" ? trimmed : trimmed.toLowerCase();
}

/**
 * Creates a new 60-minute crypto invoice with a unique 0.0001–0.0099 offset.
 * Enforces DB-backed rate limit (10/hr) and max 3 open invoices per user.
 */
export async function createCryptoInvoice(params: {
  userId: string;
  coin: string;
  network: string;
  amountUsd: number;
}) {
  const netConfig = await findEnabledCryptoNetwork(params.coin, params.network);
  if (!netConfig || !netConfig.binanceNetworkCode) {
    throw new Error("Selected coin or network is currently unavailable.");
  }

  const baseDec = new Prisma.Decimal(params.amountUsd).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  if (baseDec.lt(netConfig.minUsd) || baseDec.gt(netConfig.maxUsd)) {
    throw new Error(
      `Amount must be between $${netConfig.minUsd} and $${netConfig.maxUsd} USD for ${netConfig.coin} (${netConfig.displayName}).`
    );
  }

  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const [recentCount, openCount] = await Promise.all([
    prisma.cryptoInvoice.count({
      where: { userId: params.userId, createdAt: { gte: oneHourAgo } },
    }),
    prisma.cryptoInvoice.count({
      where: {
        userId: params.userId,
        status: { in: ["awaiting_payment", "confirming"] },
        expiresAt: { gt: new Date() },
      },
    }),
  ]);

  if (recentCount >= MAX_INVOICES_PER_HOUR) {
    throw new Error("Invoice rate limit reached (max 10 per hour). Please wait a little while.");
  }
  if (openCount >= MAX_OPEN_INVOICES_PER_USER) {
    throw new Error(
      "You already have 3 open crypto invoices. Please pay or cancel an existing invoice first."
    );
  }

  const usdToInrRate = new Prisma.Decimal(getCryptoUsdToInrRate()).toDecimalPlaces(
    4,
    Prisma.Decimal.ROUND_HALF_UP
  );
  const creditInr = baseDec.mul(usdToInrRate).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

  // Pick a random unique 0.0001..0.0099 offset among open invoices for (coin, network)
  const openAmounts = await prisma.cryptoInvoice.findMany({
    where: {
      coin: netConfig.coin,
      network: netConfig.binanceNetworkCode,
      status: { in: ["awaiting_payment", "confirming"] },
    },
    select: { payAmount: true },
  });
  const takenSet = new Set(openAmounts.map((r) => new Prisma.Decimal(r.payAmount).toFixed(4)));

  const candidateOffsets: number[] = [];
  for (let i = 1; i <= 99; i++) {
    const candidate = baseDec.plus(new Prisma.Decimal(i).div(10000)).toFixed(4);
    if (!takenSet.has(candidate)) candidateOffsets.push(i);
  }

  if (candidateOffsets.length === 0) {
    throw new Error("Too many pending deposits on this network, try again in a few minutes");
  }

  // Shuffle candidateOffsets and attempt insert (handles concurrent race via partial unique index)
  for (let attempt = 0; attempt < Math.min(8, candidateOffsets.length); attempt++) {
    const idx = crypto.randomInt(0, candidateOffsets.length);
    const offsetInt = candidateOffsets.splice(idx, 1)[0];
    const payAmount = baseDec.plus(new Prisma.Decimal(offsetInt).div(10000));
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + INVOICE_EXPIRY_MINUTES * 60 * 1000);

    try {
      const invoice = await prisma.cryptoInvoice.create({
        data: {
          userId: params.userId,
          coin: netConfig.coin,
          network: netConfig.binanceNetworkCode,
          baseAmount: baseDec,
          payAmount,
          usdToInrRate,
          creditInr,
          address: netConfig.address,
          memo: netConfig.memo,
          status: "awaiting_payment",
          createdAt,
          expiresAt,
        },
      });
      return { invoice, networkDisplayName: netConfig.displayName, txidFormat: netConfig.txidFormat, confirmationsNote: netConfig.confirmationsNote };
    } catch (err: any) {
      if (err?.code === "P2002" || String(err?.message || "").includes("crypto_invoices_open_unique_amount")) {
        continue;
      }
      throw err;
    }
  }

  throw new Error("Too many pending deposits on this network, try again in a few minutes");
}

/**
 * Credits a crypto invoice atomically inside a Prisma interactive transaction using
 * SELECT ... FOR UPDATE + atomic UPDATE "User" SET "walletBalance" = "walletBalance" + $1 RETURNING "walletBalance".
 * Strictly idempotent: running twice never double-credits.
 */
export async function creditCryptoInvoiceIdempotent(params: {
  invoiceId: string;
  binanceDepositId?: string | null;
  txid?: string | null;
  confirmations?: number;
  adminUserId?: string;
}): Promise<{ credited: boolean; alreadyPaid: boolean; newBalance: number; creditInr: number }> {
  return prisma.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{
          id: string;
          user_id: string;
          coin: string;
          network: string;
          credit_inr: Prisma.Decimal;
          txid: string | null;
          status: string;
        }>
      >`
        SELECT id, user_id, coin, network, credit_inr, txid, status::text
        FROM "crypto_invoices"
        WHERE id = ${params.invoiceId}::uuid
        FOR UPDATE
      `;

      const inv = rows[0];
      if (!inv) {
        throw new Error("Invoice not found.");
      }

      if (inv.status === "paid") {
        const u = await tx.user.findUnique({
          where: { id: inv.user_id },
          select: { walletBalance: true },
        });
        return {
          credited: false,
          alreadyPaid: true,
          newBalance: u?.walletBalance ?? 0,
          creditInr: Number(new Prisma.Decimal(inv.credit_inr).toFixed(2)),
        };
      }

      if (["cancelled", "expired"].includes(inv.status) && !params.adminUserId) {
        throw new Error(`Cannot credit invoice in status '${inv.status}'.`);
      }

      const creditInrNum = Number(new Prisma.Decimal(inv.credit_inr).toDecimalPlaces(2).toFixed(2));
      const updatedUser = await tx.$queryRaw<Array<{ walletBalance: number }>>`
        UPDATE "User"
        SET "walletBalance" = "walletBalance" + ${creditInrNum}
        WHERE "id" = ${inv.user_id}
        RETURNING "walletBalance"
      `;

      const newBalance = updatedUser[0]?.walletBalance ?? creditInrNum;
      const effectiveTxid = params.txid || inv.txid || "MANUAL_ADMIN_APPROVAL";

      await tx.walletTransaction.create({
        data: {
          userId: inv.user_id,
          type: "CREDIT",
          amount: creditInrNum,
          balanceAfter: newBalance,
          referenceId: inv.id,
          description: `Crypto Deposit (${inv.coin} ${inv.network}) • TxID: ${effectiveTxid.slice(0, 20)}...`,
        },
      });

      const now = new Date();
      await tx.$executeRaw`
        UPDATE "crypto_invoices"
        SET
          status = 'paid'::"CryptoInvoiceStatus",
          paid_at = ${now},
          last_checked_at = ${now},
          last_error = NULL,
          txid = COALESCE(${params.txid ?? null}, txid),
          binance_deposit_id = COALESCE(${params.binanceDepositId ?? null}, binance_deposit_id),
          confirmations = GREATEST(confirmations, ${params.confirmations ?? 0}),
          reviewed_by = COALESCE(${params.adminUserId ?? null}, reviewed_by),
          reviewed_at = CASE WHEN ${params.adminUserId ?? null}::text IS NOT NULL THEN ${now} ELSE reviewed_at END
        WHERE id = ${inv.id}::uuid
      `;

      return {
        credited: true,
        alreadyPaid: false,
        newBalance,
        creditInr: creditInrNum,
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }
  );
}

async function recordAttempt(params: {
  userId: string;
  invoiceId: string;
  txid: string;
  ip?: string | null;
  userAgent?: string | null;
  result: string;
  reason?: string | null;
}) {
  await prisma.cryptoPaymentAttempt.create({
    data: {
      userId: params.userId,
      invoiceId: params.invoiceId,
      txid: params.txid.slice(0, 200),
      ip: params.ip?.slice(0, 100) || null,
      userAgent: params.userAgent?.slice(0, 300) || null,
      result: params.result,
      reason: params.reason?.slice(0, 500) || null,
    },
  });
}

async function releaseTxidClaim(network: string, txid: string, invoiceId: string) {
  await prisma.$executeRaw`
    DELETE FROM "crypto_used_txids"
    WHERE network = ${network} AND txid = ${txid} AND invoice_id = ${invoiceId}::uuid
  `;
}

function getNetworkFormatForCoinAndCode(
  networks: Awaited<ReturnType<typeof getResolvedCryptoNetworks>>,
  coin: string,
  networkCode: string
): "EVM" | "TRON" | "SOLANA" {
  const match = networks.find(
    (n) =>
      n.coin === coin &&
      (n.binanceNetworkCode === networkCode || n.candidateCodes.includes(networkCode) || n.networkKey === networkCode)
  );
  if (match) return match.txidFormat;
  if (networkCode === "TRX" || networkCode === "TRC20") return "TRON";
  if (networkCode === "SOL" || networkCode === "SOLANA") return "SOLANA";
  return "EVM";
}

export interface VerifyOutcome {
  status: "paid" | "confirming" | "rejected" | "review" | "expired" | "error";
  message: string;
  confirmations?: number;
  creditInr?: number;
  newBalance?: number;
  httpStatus?: number;
}

/**
 * Matches a Binance deposit record against an invoice and applies status transitions.
 */
async function evaluateBinanceRecord(params: {
  invoice: {
    id: string;
    userId: string;
    coin: string;
    network: string;
    payAmount: Prisma.Decimal;
    address: string;
    memo: string | null;
    createdAt: Date;
    expiresAt: Date;
    failedAttempts: number;
  };
  normalizedTxid: string;
  isInternalTransfer: boolean;
  txidFormat: "EVM" | "TRON" | "SOLANA";
  records: BinanceDepositRecord[];
  ip?: string | null;
  userAgent?: string | null;
}): Promise<VerifyOutcome> {
  const { invoice, normalizedTxid, txidFormat, records } = params;

  // Match txId (or Binance internal transfer record)
  const record = records.find((r) => {
    const recTx = normalizeRecordTxid(r.txId, txidFormat);
    if (recTx === normalizedTxid) return true;
    if (params.isInternalTransfer && r.transferType === 1 && recTx.toLowerCase() === normalizedTxid.toLowerCase()) {
      return true;
    }
    return false;
  });

  if (!record) {
    await prisma.cryptoInvoice.update({
      where: { id: invoice.id },
      data: {
        status: "confirming",
        txid: normalizedTxid,
        lastCheckedAt: new Date(),
        lastError: null,
      },
    });
    await recordAttempt({
      userId: invoice.userId,
      invoiceId: invoice.id,
      txid: normalizedTxid,
      ip: params.ip,
      userAgent: params.userAgent,
      result: "CONFIRMING_NOT_FOUND_YET",
      reason: "Transaction not indexed by Binance yet; queued for automatic confirmation.",
    });
    return {
      status: "confirming",
      message: "Transaction submitted. Waiting for Binance confirmation — you can close this page, we'll credit automatically.",
    };
  }

  // Verify coin & network
  const recCoin = String(record.coin || "").toUpperCase();
  const recNet = String(record.network || "").toUpperCase();
  if (recCoin !== invoice.coin.toUpperCase() || recNet !== invoice.network.toUpperCase()) {
    const reason = `Network/coin mismatch: expected ${invoice.coin} (${invoice.network}), got ${recCoin} (${recNet}). Please contact support with Invoice ID ${invoice.id}.`;
    await releaseTxidClaim(invoice.network, normalizedTxid, invoice.id);
    const nextFail = invoice.failedAttempts + 1;
    await prisma.cryptoInvoice.update({
      where: { id: invoice.id },
      data: {
        failedAttempts: nextFail,
        lastError: reason,
        status: nextFail >= MAX_FAILED_ATTEMPTS_PER_INVOICE ? "rejected" : undefined,
      },
    });
    await recordAttempt({
      userId: invoice.userId,
      invoiceId: invoice.id,
      txid: normalizedTxid,
      ip: params.ip,
      userAgent: params.userAgent,
      result: "MISMATCH_NETWORK",
      reason,
    });
    return { status: "rejected", message: reason, httpStatus: 400 };
  }

  // Verify address & memo (skip address check only if off-chain transfer has empty address)
  const expectedAddr = normalizeAddress(invoice.address, txidFormat);
  const actualAddr = normalizeAddress(record.address, txidFormat);
  if (actualAddr !== expectedAddr) {
    const reason = `Deposit address does not match this invoice. Please contact support with Invoice ID ${invoice.id}.`;
    await releaseTxidClaim(invoice.network, normalizedTxid, invoice.id);
    const nextFail = invoice.failedAttempts + 1;
    await prisma.cryptoInvoice.update({
      where: { id: invoice.id },
      data: {
        failedAttempts: nextFail,
        lastError: reason,
        status: nextFail >= MAX_FAILED_ATTEMPTS_PER_INVOICE ? "rejected" : undefined,
      },
    });
    await recordAttempt({
      userId: invoice.userId,
      invoiceId: invoice.id,
      txid: normalizedTxid,
      ip: params.ip,
      userAgent: params.userAgent,
      result: "MISMATCH_ADDRESS",
      reason,
    });
    return { status: "rejected", message: reason, httpStatus: 400 };
  }

  if (invoice.memo && String(record.addressTag || "").trim() !== invoice.memo.trim()) {
    const reason = `Deposit memo/tag mismatch. Please contact support with Invoice ID ${invoice.id}.`;
    await releaseTxidClaim(invoice.network, normalizedTxid, invoice.id);
    const nextFail = invoice.failedAttempts + 1;
    await prisma.cryptoInvoice.update({
      where: { id: invoice.id },
      data: {
        failedAttempts: nextFail,
        lastError: reason,
        status: nextFail >= MAX_FAILED_ATTEMPTS_PER_INVOICE ? "rejected" : undefined,
      },
    });
    await recordAttempt({
      userId: invoice.userId,
      invoiceId: invoice.id,
      txid: normalizedTxid,
      ip: params.ip,
      userAgent: params.userAgent,
      result: "MISMATCH_MEMO",
      reason,
    });
    return { status: "rejected", message: reason, httpStatus: 400 };
  }

  // Exact decimal amount match (no floats)
  const recAmount = new Prisma.Decimal(String(record.amount || "0"));
  const expectedAmount = new Prisma.Decimal(invoice.payAmount);
  if (!recAmount.eq(expectedAmount)) {
    const reason = `Amount mismatch: expected ${expectedAmount.toFixed(4)} ${invoice.coin}, found ${recAmount.toFixed(4)} ${invoice.coin}. Please contact support with Invoice ID ${invoice.id}.`;
    await releaseTxidClaim(invoice.network, normalizedTxid, invoice.id);
    const nextFail = invoice.failedAttempts + 1;
    await prisma.cryptoInvoice.update({
      where: { id: invoice.id },
      data: {
        failedAttempts: nextFail,
        lastError: reason,
        status: nextFail >= MAX_FAILED_ATTEMPTS_PER_INVOICE ? "rejected" : undefined,
      },
    });
    await recordAttempt({
      userId: invoice.userId,
      invoiceId: invoice.id,
      txid: normalizedTxid,
      ip: params.ip,
      userAgent: params.userAgent,
      result: "MISMATCH_AMOUNT",
      reason,
    });
    return { status: "rejected", message: reason, httpStatus: 400 };
  }

  // Check insertTime is within [createdAt, expiresAt]
  if (
    typeof record.insertTime !== "number" ||
    record.insertTime < invoice.createdAt.getTime() ||
    record.insertTime > invoice.expiresAt.getTime()
  ) {
    const reason = `Transaction timestamp is outside this invoice's 60-minute window. Please contact support with Invoice ID ${invoice.id}.`;
    await releaseTxidClaim(invoice.network, normalizedTxid, invoice.id);
    const nextFail = invoice.failedAttempts + 1;
    await prisma.cryptoInvoice.update({
      where: { id: invoice.id },
      data: {
        failedAttempts: nextFail,
        lastError: reason,
        status: nextFail >= MAX_FAILED_ATTEMPTS_PER_INVOICE ? "rejected" : undefined,
      },
    });
    await recordAttempt({
      userId: invoice.userId,
      invoiceId: invoice.id,
      txid: normalizedTxid,
      ip: params.ip,
      userAgent: params.userAgent,
      result: "MISMATCH_TIME",
      reason,
    });
    return { status: "rejected", message: reason, httpStatus: 400 };
  }

  const confirmations = parseConfirmations(record.confirmTimes);

  // Travel rule check
  if (record.travelRuleStatus === 1) {
    await prisma.cryptoInvoice.update({
      where: { id: invoice.id },
      data: {
        status: "review",
        txid: normalizedTxid,
        binanceDepositId: record.id || null,
        confirmations,
        lastCheckedAt: new Date(),
        lastError: "Flagged for Travel Rule verification by Binance.",
      },
    });
    await recordAttempt({
      userId: invoice.userId,
      invoiceId: invoice.id,
      txid: normalizedTxid,
      ip: params.ip,
      userAgent: params.userAgent,
      result: "TRAVEL_RULE_REVIEW",
      reason: "Flagged by travelRuleStatus=1",
    });
    return {
      status: "review",
      message: "Deposit is under compliance review. An admin will process it shortly.",
      confirmations,
    };
  }

  // Binance status handling:
  // 1 (success) or 6 (credited but cannot withdraw) => CREDIT
  if (record.status === 1 || record.status === 6) {
    const creditRes = await creditCryptoInvoiceIdempotent({
      invoiceId: invoice.id,
      binanceDepositId: record.id || null,
      txid: normalizedTxid,
      confirmations,
    });
    await recordAttempt({
      userId: invoice.userId,
      invoiceId: invoice.id,
      txid: normalizedTxid,
      ip: params.ip,
      userAgent: params.userAgent,
      result: "CREDITED",
      reason: `Credited ₹${creditRes.creditInr.toFixed(2)} (deposit ${record.id})`,
    });
    return {
      status: "paid",
      message: `Credited ₹${creditRes.creditInr.toFixed(2)} to your wallet.`,
      confirmations,
      creditInr: creditRes.creditInr,
      newBalance: creditRes.newBalance,
    };
  }

  // 7 (wrong deposit) or 2 (rejected) => REJECT
  if (record.status === 7 || record.status === 2) {
    const reason = "Binance marked this deposit as rejected or wrong deposit.";
    await prisma.cryptoInvoice.update({
      where: { id: invoice.id },
      data: {
        status: "rejected",
        txid: normalizedTxid,
        binanceDepositId: record.id || null,
        lastCheckedAt: new Date(),
        lastError: reason,
      },
    });
    await recordAttempt({
      userId: invoice.userId,
      invoiceId: invoice.id,
      txid: normalizedTxid,
      ip: params.ip,
      userAgent: params.userAgent,
      result: "BINANCE_REJECTED",
      reason,
    });
    return { status: "rejected", message: reason, httpStatus: 400 };
  }

  // 0 (pending) or 8 (waiting user confirm) => CONFIRMING
  await prisma.cryptoInvoice.update({
    where: { id: invoice.id },
    data: {
      status: "confirming",
      txid: normalizedTxid,
      binanceDepositId: record.id || null,
      confirmations,
      lastCheckedAt: new Date(),
      lastError: null,
    },
  });
  await recordAttempt({
    userId: invoice.userId,
    invoiceId: invoice.id,
    txid: normalizedTxid,
    ip: params.ip,
    userAgent: params.userAgent,
    result: "CONFIRMING",
    reason: `Binance status=${record.status}, confirmations=${confirmations}`,
  });
  return {
    status: "confirming",
    message: "Deposit detected and confirming on-chain. You can close this page — we'll credit automatically.",
    confirmations,
  };
}

/**
 * Submits a TxID for an awaiting_payment invoice, enforces DB-backed rate limits,
 * claims TxID atomically, queries Binance deposit history, and credits/confirms/rejects.
 */
export async function submitAndVerifyTxid(params: {
  invoiceId: string;
  userId: string;
  rawTxid: string;
  ip?: string | null;
  userAgent?: string | null;
}): Promise<VerifyOutcome> {
  // 1. DB-backed rate limits: max 10 submissions per 10 min per user AND per IP
  const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000);
  const [userAttempts, ipAttempts] = await Promise.all([
    prisma.cryptoPaymentAttempt.count({
      where: { userId: params.userId, createdAt: { gte: tenMinAgo } },
    }),
    params.ip
      ? prisma.cryptoPaymentAttempt.count({
          where: { ip: params.ip.slice(0, 100), createdAt: { gte: tenMinAgo } },
        })
      : Promise.resolve(0),
  ]);

  if (userAttempts >= MAX_TXID_ATTEMPTS_10M || ipAttempts >= MAX_TXID_ATTEMPTS_10M) {
    return {
      status: "error",
      message: "Too many verification attempts. Please wait 10 minutes before trying again.",
      httpStatus: 429,
    };
  }

  const networks = await getResolvedCryptoNetworks();

  // 2. Lock invoice, check ownership, status, expiry, failedAttempts, and claim TxID atomically
  let lockedInvoice: any;
  let txidFormat: "EVM" | "TRON" | "SOLANA" = "EVM";
  let normalizedTxid = "";
  let isInternalTransfer = false;

  try {
    const claimResult = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<any[]>`
        SELECT id, user_id, coin, network, base_amount, pay_amount, credit_inr, address, memo, status::text, failed_attempts, created_at, expires_at
        FROM "crypto_invoices"
        WHERE id = ${params.invoiceId}::uuid
        FOR UPDATE
      `;
      const inv = rows[0];
      if (!inv || inv.user_id !== params.userId) {
        return { error: "Invoice not found.", httpStatus: 404 };
      }
      if (inv.status === "paid") {
        return { error: "This invoice has already been paid.", httpStatus: 400 };
      }
      if (inv.status !== "awaiting_payment") {
        return { error: `Invoice cannot accept TxID in status '${inv.status}'.`, httpStatus: 400 };
      }
      if (Date.now() >= new Date(inv.expires_at).getTime()) {
        await tx.$executeRaw`
          UPDATE "crypto_invoices" SET status = 'expired'::"CryptoInvoiceStatus" WHERE id = ${inv.id}::uuid
        `;
        return { error: "This invoice has expired. Please start a new deposit.", httpStatus: 400, expired: true };
      }
      if (inv.failed_attempts >= MAX_FAILED_ATTEMPTS_PER_INVOICE) {
        await tx.$executeRaw`
          UPDATE "crypto_invoices" SET status = 'rejected'::"CryptoInvoiceStatus", last_error = 'Locked after 5 failed TxID attempts' WHERE id = ${inv.id}::uuid
        `;
        return { error: "Invoice locked after 5 failed attempts. Contact support.", httpStatus: 403 };
      }

      const fmt = getNetworkFormatForCoinAndCode(networks, inv.coin, inv.network);
      const val = validateAndNormalizeTxid(params.rawTxid, fmt);
      if (!val.valid || !val.normalized) {
        return { error: val.error || "Invalid TxID format.", httpStatus: 400 };
      }

      // Atomic claim in crypto_used_txids (PRIMARY KEY (network, txid))
      try {
        await tx.$executeRaw`
          INSERT INTO "crypto_used_txids" ("network", "txid", "invoice_id", "user_id")
          VALUES (${inv.network}, ${val.normalized}, ${inv.id}::uuid, ${params.userId})
        `;
      } catch (insErr: any) {
        if (insErr?.code === "P2002" || String(insErr?.message || "").includes("duplicate key") || String(insErr?.message || "").includes("23505")) {
          return { error: "This TxID has already been used.", httpStatus: 409, duplicateTxid: true };
        }
        throw insErr;
      }

      return {
        inv,
        fmt,
        normalized: val.normalized,
        isInternal: Boolean(val.isInternalTransfer),
      };
    });

    if ("error" in claimResult) {
      await recordAttempt({
        userId: params.userId,
        invoiceId: params.invoiceId,
        txid: params.rawTxid,
        ip: params.ip,
        userAgent: params.userAgent,
        result: claimResult.duplicateTxid ? "DUPLICATE_TXID" : "PRECHECK_REJECTED",
        reason: claimResult.error,
      });
      return {
        status: claimResult.expired ? "expired" : "error",
        message: claimResult.error || "Verification failed.",
        httpStatus: claimResult.httpStatus || 400,
      };
    }

    lockedInvoice = claimResult.inv;
    txidFormat = claimResult.fmt;
    normalizedTxid = claimResult.normalized;
    isInternalTransfer = claimResult.isInternal;
  } catch (err: any) {
    return {
      status: "error",
      message: err?.message || "Unable to verify payment right now.",
      httpStatus: 500,
    };
  }

  // 3. Query Binance GET /sapi/v1/capital/deposit/hisrec
  const createdAt = new Date(lockedInvoice.created_at);
  const expiresAt = new Date(lockedInvoice.expires_at);
  let records: BinanceDepositRecord[];
  try {
    records = await fetchBinanceDepositHistory({
      coin: lockedInvoice.coin,
      txId: normalizedTxid,
      startTime: createdAt.getTime(),
      endTime: Date.now(),
    });
  } catch (err: any) {
    if (err instanceof BinanceApiRateLimitError || err instanceof BinanceApiUnavailableError) {
      // Never reject when Binance is down/rate-limited; mark confirming for automatic retry
      await prisma.cryptoInvoice.update({
        where: { id: lockedInvoice.id },
        data: {
          status: "confirming",
          txid: normalizedTxid,
          lastCheckedAt: new Date(),
          lastError: "Binance verification temporarily delayed; retrying automatically.",
        },
      });
      await recordAttempt({
        userId: params.userId,
        invoiceId: lockedInvoice.id,
        txid: normalizedTxid,
        ip: params.ip,
        userAgent: params.userAgent,
        result: "BINANCE_UNAVAILABLE_CONFIRMING",
        reason: err?.message,
      });
      return {
        status: "confirming",
        message: "Verification is queued due to network delay. You can close this page — we'll credit automatically.",
      };
    }
    throw err;
  }

  return evaluateBinanceRecord({
    invoice: {
      id: lockedInvoice.id,
      userId: lockedInvoice.user_id,
      coin: lockedInvoice.coin,
      network: lockedInvoice.network,
      payAmount: new Prisma.Decimal(lockedInvoice.pay_amount),
      address: lockedInvoice.address,
      memo: lockedInvoice.memo,
      createdAt,
      expiresAt,
      failedAttempts: lockedInvoice.failed_attempts,
    },
    normalizedTxid,
    isInternalTransfer,
    txidFormat,
    records,
    ip: params.ip,
    userAgent: params.userAgent,
  });
}

/**
 * Re-checks a single 'confirming' invoice with Binance (idempotent, row-locked).
 * Used both by the background worker and by GET /api/crypto/invoices/:id (throttled to <= once per 20s).
 */
export async function recheckConfirmingInvoice(invoiceId: string): Promise<VerifyOutcome | null> {
  const locked = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<any[]>`
      SELECT id, user_id, coin, network, pay_amount, address, memo, txid, status::text, failed_attempts, created_at, expires_at, last_checked_at
      FROM "crypto_invoices"
      WHERE id = ${invoiceId}::uuid
      FOR UPDATE SKIP LOCKED
    `;
    const inv = rows[0];
    if (!inv || inv.status !== "confirming" || !inv.txid) return null;

    // Confirmation allowed up to 60 minutes after expires_at
    const confirmDeadline = new Date(inv.expires_at).getTime() + 60 * 60 * 1000;
    if (Date.now() > confirmDeadline) {
      await tx.$executeRaw`
        UPDATE "crypto_invoices"
        SET status = 'review'::"CryptoInvoiceStatus", last_checked_at = NOW(), last_error = 'Confirmation window (expires_at + 60m) exceeded'
        WHERE id = ${inv.id}::uuid
      `;
      return { timedOut: true as const, inv };
    }

    await tx.$executeRaw`
      UPDATE "crypto_invoices" SET last_checked_at = NOW() WHERE id = ${inv.id}::uuid
    `;
    return { timedOut: false as const, inv };
  });

  if (!locked) return null;
  if (locked.timedOut) {
    return {
      status: "review",
      message: "Confirmation took longer than expected and is now under admin review.",
    };
  }

  const inv = locked.inv;
  const networks = await getResolvedCryptoNetworks();
  const txidFormat = getNetworkFormatForCoinAndCode(networks, inv.coin, inv.network);
  const isInternalTransfer = /^off-chain\s+transfer\s+/i.test(inv.txid);

  let records: BinanceDepositRecord[];
  try {
    records = await fetchBinanceDepositHistory({
      coin: inv.coin,
      txId: inv.txid,
      startTime: new Date(inv.created_at).getTime(),
      endTime: Date.now(),
    });
  } catch (err: any) {
    if (err instanceof BinanceApiRateLimitError || err instanceof BinanceApiUnavailableError) {
      return {
        status: "confirming",
        message: "Still confirming — retrying automatically.",
      };
    }
    throw err;
  }

  return evaluateBinanceRecord({
    invoice: {
      id: inv.id,
      userId: inv.user_id,
      coin: inv.coin,
      network: inv.network,
      payAmount: new Prisma.Decimal(inv.pay_amount),
      address: inv.address,
      memo: inv.memo,
      createdAt: new Date(inv.created_at),
      expiresAt: new Date(inv.expires_at),
      failedAttempts: inv.failed_attempts,
    },
    normalizedTxid: inv.txid,
    isInternalTransfer,
    txidFormat,
    records,
  });
}

/**
 * Admin manual Approve or Reject on review/rejected invoices.
 * Routes approvals through the exact same transactional creditCryptoInvoiceIdempotent().
 */
export async function adminReviewCryptoInvoice(params: {
  invoiceId: string;
  adminUserId: string;
  action: "approve" | "reject";
  reason?: string;
}) {
  if (params.action === "approve") {
    const res = await creditCryptoInvoiceIdempotent({
      invoiceId: params.invoiceId,
      adminUserId: params.adminUserId,
    });
    await prisma.cryptoPaymentAttempt.create({
      data: {
        userId: params.adminUserId,
        invoiceId: params.invoiceId,
        txid: "ADMIN_MANUAL_APPROVE",
        result: "ADMIN_APPROVED",
        reason: params.reason || `Approved by admin ${params.adminUserId}`,
      },
    });
    return res;
  }

  await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{ id: string; status: string }>>`
      SELECT id, status::text FROM "crypto_invoices" WHERE id = ${params.invoiceId}::uuid FOR UPDATE
    `;
    if (!rows[0]) throw new Error("Invoice not found.");
    if (rows[0].status === "paid") throw new Error("Cannot reject an already paid invoice.");

    await tx.$executeRaw`
      UPDATE "crypto_invoices"
      SET
        status = 'rejected'::"CryptoInvoiceStatus",
        last_error = ${params.reason || "Rejected by administrator"},
        reviewed_by = ${params.adminUserId},
        reviewed_at = NOW()
      WHERE id = ${params.invoiceId}::uuid
    `;
  });

  await prisma.cryptoPaymentAttempt.create({
    data: {
      userId: params.adminUserId,
      invoiceId: params.invoiceId,
      txid: "ADMIN_MANUAL_REJECT",
      result: "ADMIN_REJECTED",
      reason: params.reason || `Rejected by admin ${params.adminUserId}`,
    },
  });

  return { rejected: true };
}
