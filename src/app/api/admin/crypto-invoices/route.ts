import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { adminReviewCryptoInvoice } from "@/lib/payments/crypto-verifier";
import {
  csrfForbiddenResponse,
  serializeCryptoInvoice,
  verifySameOriginCsrf,
} from "@/lib/payments/crypto-http";

export const dynamic = "force-dynamic";

const adminActionSchema = z.object({
  invoiceId: z.string().uuid("Invalid invoice ID."),
  action: z.enum(["approve", "reject"]),
  reason: z.string().max(300).optional(),
});

function hasDisallowedHeaderAuth(request: Request): boolean {
  return Boolean(
    request.headers.get("x-admin-key") ||
      request.headers.get("x-passkey") ||
      request.headers.get("x-api-key") ||
      request.headers.get("authorization")
  );
}

export async function GET(request: Request) {
  if (hasDisallowedHeaderAuth(request)) {
    return NextResponse.json(
      { success: false, error: "Header-based key auth is not permitted for crypto admin actions." },
      { status: 403 }
    );
  }

  const session = await getAuthSession(request);
  if (!session.authenticated || session.user?.role !== "ADMIN") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const invoices = await prisma.cryptoInvoice.findMany({
      where: {
        status: { in: ["review", "rejected", "confirming", "paid"] },
      },
      include: {
        user: { select: { id: true, username: true, name: true } },
        attempts: {
          orderBy: { createdAt: "desc" },
          take: 15,
        },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 100,
    });

    return NextResponse.json({
      success: true,
      invoices: invoices.map((inv) => ({
        ...serializeCryptoInvoice(inv),
        user: inv.user,
        attempts: inv.attempts,
      })),
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Failed to load crypto review queue." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  if (hasDisallowedHeaderAuth(request)) {
    return NextResponse.json(
      { success: false, error: "Header-based key auth is not permitted for crypto admin actions." },
      { status: 403 }
    );
  }

  if (!verifySameOriginCsrf(request)) {
    return csrfForbiddenResponse();
  }

  const session = await getAuthSession(request);
  if (!session.authenticated || session.user?.role !== "ADMIN") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = adminActionSchema.parse(body);

    const res = await adminReviewCryptoInvoice({
      invoiceId: parsed.invoiceId,
      adminUserId: session.user.id,
      action: parsed.action,
      reason: parsed.reason,
    });

    return NextResponse.json({ success: true, result: res });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: err.issues[0]?.message || "Invalid request." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to process admin action." },
      { status: 400 }
    );
  }
}
