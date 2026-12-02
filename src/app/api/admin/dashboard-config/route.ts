import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import {
  getDashboardConfig,
  saveDashboardConfig,
  computeUserRatePer1000Inr,
} from "@/lib/dashboard/dashboard-config";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getAuthSession();
  if (!session.authenticated || session.user?.role !== "ADMIN") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const [config, services] = await Promise.all([
    getDashboardConfig(),
    prisma.service.findMany({
      where: { active: true },
      select: {
        id: true,
        externalId: true,
        name: true,
        platform: true,
        category: true,
        ratePer1000: true,
        minQuantity: true,
        maxQuantity: true,
        provider: { select: { name: true, currency: true } },
        userProvider: { select: { name: true, currency: true } },
      },
      orderBy: [{ platform: "asc" }, { name: "asc" }],
      take: 500,
    }),
  ]);

  const enrichedServices = services.map((s) => {
    const currency = s.userProvider?.currency || s.provider?.currency || "INR";
    return {
      id: s.id,
      externalId: s.externalId,
      name: s.name,
      platform: s.platform,
      category: s.category,
      rawRatePer1000: s.ratePer1000,
      currency,
      userRatePer1000Inr: computeUserRatePer1000Inr(s.ratePer1000, currency, config),
      providerName: s.userProvider?.name || s.provider?.name || "Default",
      enabledForUsers: config.enabledServiceIds.includes(s.id),
    };
  });

  return NextResponse.json({
    success: true,
    config,
    services: enrichedServices,
  });
}

export async function POST(request: Request) {
  const session = await getAuthSession();
  if (!session.authenticated || session.user?.role !== "ADMIN") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const updated = await saveDashboardConfig({
      enabledServiceIds: Array.isArray(body.enabledServiceIds) ? body.enabledServiceIds : undefined,
      profitPercent: typeof body.profitPercent === "number" ? body.profitPercent : undefined,
      eurToInrRate: typeof body.eurToInrRate === "number" ? body.eurToInrRate : undefined,
      usdToInrRate: typeof body.usdToInrRate === "number" ? body.usdToInrRate : undefined,
      gbpToInrRate: typeof body.gbpToInrRate === "number" ? body.gbpToInrRate : undefined,
    });
    return NextResponse.json({ success: true, config: updated });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save dashboard config" },
      { status: 500 }
    );
  }
}
