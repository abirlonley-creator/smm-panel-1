import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { recheckConfirmingInvoice } from "@/lib/payments/crypto-verifier";
import { serializeCryptoInvoice } from "@/lib/payments/crypto-http";
import { getResolvedCryptoNetworks } from "@/lib/payments/crypto-config";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid("Invalid invoice ID.");

export async function GET(
  request: Request,
  context: { params: { id: string } }
) {
  const session = await getAuthSession(request);
  if (!session.authenticated || !session.user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const idCheck = uuidSchema.safeParse(context.params.id);
  if (!idCheck.success) {
    return NextResponse.json({ success: false, error: "Invalid invoice ID." }, { status: 400 });
  }

  try {
    let invoice = await prisma.cryptoInvoice.findFirst({
      where: { id: idCheck.data, userId: session.user.id },
    });

    if (!invoice) {
      return NextResponse.json({ success: false, error: "Invoice not found." }, { status: 404 });
    }

    // Expire overdue awaiting_payment invoice
    if (invoice.status === "awaiting_payment" && Date.now() >= invoice.expiresAt.getTime()) {
      invoice = await prisma.cryptoInvoice.update({
        where: { id: invoice.id },
        data: { status: "expired" },
      });
    }

    // Serverless-safe: re-check a 'confirming' invoice with Binance at most once every 20s
    if (
      invoice.status === "confirming" &&
      (!invoice.lastCheckedAt || Date.now() - invoice.lastCheckedAt.getTime() >= 20_000)
    ) {
      await recheckConfirmingInvoice(invoice.id).catch(() => null);
      const refreshed = await prisma.cryptoInvoice.findFirst({
        where: { id: invoice.id, userId: session.user.id },
      });
      if (refreshed) invoice = refreshed;
    }

    const networks = await getResolvedCryptoNetworks();
    const netMeta = networks.find(
      (n) =>
        n.coin === invoice!.coin &&
        (n.binanceNetworkCode === invoice!.network || n.candidateCodes.includes(invoice!.network))
    );

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { walletBalance: true },
    });

    return NextResponse.json({
      success: true,
      walletBalance: user?.walletBalance ?? 0,
      invoice: {
        ...serializeCryptoInvoice(invoice),
        networkDisplayName: netMeta?.displayName || invoice.network,
        txidFormat: netMeta?.txidFormat || "EVM",
        confirmationsNote: netMeta?.confirmationsNote || "",
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Failed to fetch invoice status." },
      { status: 500 }
    );
  }
}
