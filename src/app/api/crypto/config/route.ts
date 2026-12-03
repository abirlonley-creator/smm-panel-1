import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth/session";
import { getPublicCryptoConfig } from "@/lib/payments/crypto-config";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getAuthSession(request);
  if (!session.authenticated || !session.user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const config = await getPublicCryptoConfig();
    return NextResponse.json({ success: true, config });
  } catch {
    return NextResponse.json(
      { success: false, error: "Unable to load crypto deposit options." },
      { status: 500 }
    );
  }
}
