import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { csrfForbiddenResponse, verifySameOriginCsrf } from "@/lib/payments/crypto-http";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid("Invalid invoice ID.");

export async function POST(
  request: Request,
  context: { params: { id: string } }
) {
  if (!verifySameOriginCsrf(request)) {
    return csrfForbiddenResponse();
  }

  const session = await getAuthSession(request);
  if (!session.authenticated || !session.user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const idCheck = uuidSchema.safeParse(context.params.id);
  if (!idCheck.success) {
    return NextResponse.json({ success: false, error: "Invalid invoice ID." }, { status: 400 });
  }

  try {
    const updated = await prisma.cryptoInvoice.updateMany({
      where: {
        id: idCheck.data,
        userId: session.user.id,
        status: "awaiting_payment",
      },
      data: {
        status: "cancelled",
        lastError: "Cancelled by user",
      },
    });

    if (updated.count === 0) {
      return NextResponse.json(
        { success: false, error: "Invoice cannot be cancelled or was not found." },
        { status: 400 }
      );
    }

    return NextResponse.json({ success: true, status: "cancelled" });
  } catch {
    return NextResponse.json(
      { success: false, error: "Failed to cancel invoice." },
      { status: 500 }
    );
  }
}
