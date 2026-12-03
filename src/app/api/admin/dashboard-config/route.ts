import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import {
  getDashboardConfig,
  saveDashboardConfig,
  computeUserRatePer1000Inr,
} from "@/lib/dashboard/dashboard-config";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getAuthSession();
  if (!session.authenticated || session.user?.role !== "ADMIN") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search")?.trim() || "";
  const providerFilter = searchParams.get("providerId")?.trim() || "";

  const config = await getDashboardConfig();

  const where: any = { active: true };
  if (providerFilter) {
    where.OR = [{ userProviderId: providerFilter }, { providerId: providerFilter }];
  }
  if (search) {
    where.AND = [
      {
        OR: [
          { externalId: { contains: search, mode: "insensitive" } },
          { providerServiceId: { contains: search, mode: "insensitive" } },
          { name: { contains: search, mode: "insensitive" } },
          { platform: { contains: search, mode: "insensitive" } },
          { category: { contains: search, mode: "insensitive" } },
        ],
      },
    ];
  }

  const [services, selectedServices, providers] = await Promise.all([
    prisma.service.findMany({
      where,
      select: {
        id: true,
        externalId: true,
        providerServiceId: true,
        name: true,
        platform: true,
        category: true,
        ratePer1000: true,
        minQuantity: true,
        maxQuantity: true,
        userProviderId: true,
        providerId: true,
        provider: { select: { name: true, currency: true } },
        userProvider: { select: { name: true, currency: true } },
      },
      orderBy: [{ platform: "asc" }, { name: "asc" }],
      take: 200,
    }),
    config.enabledServiceIds.length > 0
      ? prisma.service.findMany({
          where: { id: { in: config.enabledServiceIds } },
          select: {
            id: true,
            externalId: true,
            providerServiceId: true,
            name: true,
            platform: true,
            category: true,
            ratePer1000: true,
            minQuantity: true,
            maxQuantity: true,
            userProviderId: true,
            providerId: true,
            provider: { select: { name: true, currency: true } },
            userProvider: { select: { name: true, currency: true } },
          },
        })
      : Promise.resolve([]),
    prisma.userProviderConnection.findMany({
      where: { user: { role: "ADMIN" } },
      select: { id: true, name: true, currency: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  // Merge selected services at top (deduped) so admin always sees enabled items
  const mergedMap = new Map<string, (typeof services)[number]>();
  for (const s of selectedServices) mergedMap.set(s.id, s);
  for (const s of services) mergedMap.set(s.id, s);
  const merged = Array.from(mergedMap.values());

  const enrichedServices = merged.map((s) => {
    const currency = s.userProvider?.currency || s.provider?.currency || "INR";
    return {
      id: s.id,
      externalId: s.providerServiceId || s.externalId,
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
    providers,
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
