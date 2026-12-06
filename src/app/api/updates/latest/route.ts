import { NextResponse } from "next/server";
import { getWhatsNewConfig } from "@/lib/updates/update-card-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const config = await getWhatsNewConfig();
    return NextResponse.json({
      success: true,
      updateCard: config.enabled ? config : null,
    });
  } catch {
    return NextResponse.json({ success: true, updateCard: null });
  }
}
