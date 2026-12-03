import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { submitAndVerifyTxid } from "@/lib/payments/crypto-verifier";
import {
  csrfForbiddenResponse,
  getClientIp,
  verifySameOriginCsrf,
} from "@/lib/payments/crypto-http";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid("Invalid invoice ID.");
const submitTxidSchema = z.object({
  txid: z.string().min(10, "Transaction ID is required.").max(200),
});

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
    const body = await request.json();
    const parsed = submitTxidSchema.parse(body);

    const outcome = await submitAndVerifyTxid({
      invoiceId: idCheck.data,
      userId: session.user.id,
      rawTxid: parsed.txid,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent"),
    });

    if (outcome.status === "error" || outcome.status === "rejected" || outcome.status === "expired") {
      return NextResponse.json(
        {
          success: false,
          status: outcome.status,
          error: outcome.message,
        },
        { status: outcome.httpStatus || 400 }
      );
    }

    return NextResponse.json({
      success: true,
      status: outcome.status,
      message: outcome.message,
      confirmations: outcome.confirmations,
      creditInr: outcome.creditInr,
      newBalance: outcome.newBalance,
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: err.issues[0]?.message || "Invalid TxID." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { success: false, error: "Unable to verify payment right now." },
      { status: 500 }
    );
  }
}
