import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { checkVerifyRateLimit } from "@/lib/payments/verify-rate-limit";
import { z } from "zod";

export const dynamic = "force-dynamic";

const verifyDepositSchema = z.object({
  depositId: z.string().optional(),
  txnId: z.string().min(5, "Binance Order ID or Transaction ID is required"),
  senderBinanceId: z.string().optional(),
});

export async function POST(request: Request) {
  const session = await getAuthSession(request);
  if (!session.authenticated || !session.user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const limit = checkVerifyRateLimit(session.user.id);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: `Too many verification attempts. Please wait ${limit.retryAfterSeconds} seconds and try again.`,
      },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  try {
    const body = await request.json();
    const parsed = verifyDepositSchema.parse(body);

    // Auto-approval is disabled: push the deposit request to admin for manual approval
    const targetDeposit = parsed.depositId
      ? await prisma.paymentDeposit.findFirst({
          where: { id: parsed.depositId, userId: session.user.id },
        })
      : await prisma.paymentDeposit.findFirst({
          where: { userId: session.user.id, status: "PENDING" },
          orderBy: { createdAt: "desc" },
        });

    if (targetDeposit && targetDeposit.status === "PENDING") {
      await prisma.paymentDeposit.update({
        where: { id: targetDeposit.id },
        data: {
          txnId: parsed.txnId.trim(),
          senderBinanceId: parsed.senderBinanceId?.trim() || targetDeposit.senderBinanceId,
        },
      });
    }

    return NextResponse.json(
      {
        success: false,
        requiresAdminReview: true,
        autoVerifyStatus: "MANUAL_REVIEW",
        error: "Auto-approval is disabled. Your deposit request has been sent to the admin for manual approval.",
        message: "Deposit request sent to admin for manual approval.",
        deposit: targetDeposit,
      },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Payment verification failed" },
      { status: 400 }
    );
  }
}
