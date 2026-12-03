import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

/**
 * Verifies same-origin Origin/Referer for state-changing requests authenticated via cookies.
 */
export function verifySameOriginCsrf(request: Request): boolean {
  const cookieHeader = request.headers.get("cookie") || "";
  const usesCookie =
    cookieHeader.includes("smm_session_token=") || cookieHeader.includes("smm_admin_auth=");
  const hasBearer = Boolean(request.headers.get("authorization"));

  // Non-cookie programmatic requests don't need browser CSRF Origin check
  if (!usesCookie || hasBearer) return true;

  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!host) return true;

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }

  // Same-origin fetch without Origin/Referer in local tests
  return process.env.NODE_ENV !== "production";
}

export function getClientIp(request: Request): string | null {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return request.headers.get("x-real-ip") || null;
}

export function serializeCryptoInvoice(inv: any) {
  return {
    id: inv.id,
    coin: inv.coin,
    network: inv.network,
    baseAmount: new Prisma.Decimal(inv.baseAmount).toFixed(2),
    payAmount: new Prisma.Decimal(inv.payAmount).toFixed(4),
    usdToInrRate: new Prisma.Decimal(inv.usdToInrRate).toFixed(2),
    creditInr: Number(new Prisma.Decimal(inv.creditInr).toFixed(2)),
    address: inv.address,
    memo: inv.memo || null,
    txid: inv.txid || null,
    confirmations: inv.confirmations ?? 0,
    status: inv.status,
    failedAttempts: inv.failedAttempts ?? 0,
    lastError: inv.lastError || null,
    createdAt: inv.createdAt instanceof Date ? inv.createdAt.toISOString() : inv.createdAt,
    expiresAt: inv.expiresAt instanceof Date ? inv.expiresAt.toISOString() : inv.expiresAt,
    paidAt: inv.paidAt instanceof Date ? inv.paidAt.toISOString() : inv.paidAt || null,
    serverTime: new Date().toISOString(),
  };
}

export function csrfForbiddenResponse() {
  return NextResponse.json(
    { success: false, error: "Invalid request origin (CSRF protection)." },
    { status: 403 }
  );
}
