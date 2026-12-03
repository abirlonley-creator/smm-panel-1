import { prisma } from "@/lib/prisma";
import { recheckConfirmingInvoice } from "./crypto-verifier";

export interface CryptoWorkerTickResult {
  expiredCount: number;
  checkedCount: number;
  creditedCount: number;
  reviewCount: number;
}

/**
 * Runs one cycle of crypto deposit maintenance:
 * 1. Expires overdue 'awaiting_payment' invoices.
 * 2. Claims up to 20 'confirming' invoices using FOR UPDATE SKIP LOCKED and re-checks them with Binance.
 */
export async function runCryptoDepositWorkerTick(): Promise<CryptoWorkerTickResult> {
  let expiredCount = 0;
  let checkedCount = 0;
  let creditedCount = 0;
  let reviewCount = 0;

  try {
    const expiredRes = await prisma.$executeRaw`
      UPDATE "crypto_invoices"
      SET status = 'expired'::"CryptoInvoiceStatus"
      WHERE status = 'awaiting_payment'::"CryptoInvoiceStatus"
        AND expires_at <= NOW()
    `;
    expiredCount = Number(expiredRes || 0);
  } catch (err: any) {
    console.warn("[CRYPTO-WORKER] Expire step warning:", err?.message || err);
  }

  let candidateIds: string[] = [];
  try {
    const rows = await prisma.$transaction(async (tx) => {
      return tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM "crypto_invoices"
        WHERE status = 'confirming'::"CryptoInvoiceStatus"
          AND (last_checked_at IS NULL OR last_checked_at <= NOW() - INTERVAL '20 seconds')
        ORDER BY last_checked_at ASC NULLS FIRST
        LIMIT 20
        FOR UPDATE SKIP LOCKED
      `;
    });
    candidateIds = rows.map((r) => r.id);
  } catch (err: any) {
    console.warn("[CRYPTO-WORKER] Claim confirming step warning:", err?.message || err);
  }

  for (const id of candidateIds) {
    try {
      const outcome = await recheckConfirmingInvoice(id);
      if (outcome) {
        checkedCount++;
        if (outcome.status === "paid") creditedCount++;
        else if (outcome.status === "review") reviewCount++;
      }
    } catch (err: any) {
      console.warn(`[CRYPTO-WORKER] Recheck warning for invoice ${id}:`, err?.message || err);
    }
  }

  return { expiredCount, checkedCount, creditedCount, reviewCount };
}
