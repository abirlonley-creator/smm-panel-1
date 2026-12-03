import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { createCryptoInvoice } from "@/lib/payments/crypto-verifier";
import {
  csrfForbiddenResponse,
  serializeCryptoInvoice,
  verifySameOriginCsrf,
} from "@/lib/payments/crypto-http";

export const dynamic = "force-dynamic";

const createInvoiceSchema = z.object({
  coin: z.enum(["USDT", "USDC"]),
  network: z.string().min(2).max(20),
  amountUsd: z.number().positive("Amount must be greater than 0").max(100000),
});

export async function GET(request: Request) {
  const session = await getAuthSession(request);
  if (!session.authenticated || !session.user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Expire any overdue awaiting_payment invoices for this user on read
    await prisma.$executeRaw`
      UPDATE "crypto_invoices"
      SET status = 'expired'::"CryptoInvoiceStatus"
      WHERE user_id = ${session.user.id}
        AND status = 'awaiting_payment'::"CryptoInvoiceStatus"
        AND expires_at <= NOW()
    `;

    const invoices = await prisma.cryptoInvoice.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 25,
    });

    return NextResponse.json({
      success: true,
      invoices: invoices.map(serializeCryptoInvoice),
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Failed to load crypto invoices." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  if (!verifySameOriginCsrf(request)) {
    return csrfForbiddenResponse();
  }

  const session = await getAuthSession(request);
  if (!session.authenticated || !session.user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createInvoiceSchema.parse({
      coin: typeof body?.coin === "string" ? body.coin.toUpperCase() : body?.coin,
      network: body?.network,
      amountUsd: Number(body?.amountUsd),
    });

    const res = await createCryptoInvoice({
      userId: session.user.id,
      coin: parsed.coin,
      network: parsed.network,
      amountUsd: parsed.amountUsd,
    });

    return NextResponse.json(
      {
        success: true,
        invoice: {
          ...serializeCryptoInvoice(res.invoice),
          networkDisplayName: res.networkDisplayName,
          txidFormat: res.txidFormat,
          confirmationsNote: res.confirmationsNote,
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: err.issues[0]?.message || "Invalid input." },
        { status: 400 }
      );
    }
    const msg = err?.message || "Could not create crypto invoice.";
    const status = msg.includes("Too many pending deposits") ? 429 : msg.includes("rate limit") ? 429 : 400;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}
