import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/session";
import { requireAdminPermission } from "@/lib/auth/admin-permissions";
import { getWhatsNewConfig, setWhatsNewConfig } from "@/lib/updates/update-card-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getAdminSession(request);
  if (!session.authenticated) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const config = await getWhatsNewConfig();
  return NextResponse.json({ success: true, updateCard: config });
}

export async function PUT(request: Request) {
  const perm = await requireAdminPermission(request, "canEditAnnouncement");
  if (!perm.allowed) {
    return NextResponse.json({ success: false, error: perm.error }, { status: perm.status });
  }
  try {
    const body = await request.json();
    const updated = await setWhatsNewConfig(body, perm.session.label || "admin");
    return NextResponse.json({
      success: true,
      updateCard: updated,
      message: updated.enabled
        ? body.bumpVersion
          ? "New update published! Every user will see it once."
          : "Update card saved."
        : "Update card disabled.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save update card" },
      { status: 500 }
    );
  }
}
