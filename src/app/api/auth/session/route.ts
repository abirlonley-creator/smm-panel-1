import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth/session";
import { isMasterAdmin } from "@/lib/auth/master-admin";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await getAuthSession(request);

    if (!session.authenticated || !session.user) {
      return NextResponse.json({
        authenticated: false,
      });
    }

    const [userPasskeys, googlePasskey] = await Promise.all([
      prisma.passkey.findMany({
        where: {
          userId: session.user.id,
          status: "ACTIVE",
          label: { notIn: ["Account Password", "Google Account Sign-In"] },
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
      }),
      prisma.passkey.findFirst({
        where: {
          userId: session.user.id,
          label: "Google Account Sign-In",
        },
        select: { id: true },
      }),
    ]);

    const isVip = userPasskeys.length > 0 || session.role === "ADMIN";
    const activePasskey = userPasskeys[0] || session.passkey;
    const telegramUsername = session.user.telegramUsername ?? null;
    const displayName = session.user.name ?? null;
    const needsTelegramUsername = !telegramUsername && !isMasterAdmin(session.user);

    return NextResponse.json({
      authenticated: true,
      user: session.user,
      authProvider: googlePasskey ? "google" : "credentials",
      passkey: activePasskey,
      role: session.role,
      isVip,
      name: displayName,
      telegramUsername,
      needsTelegramUsername,
      label: activePasskey?.label || session.user.username,
      remainingDays: session.remainingDays,
      remainingHours: session.remainingHours,
      expiresAt: activePasskey?.expiresAt,
    });
  } catch (error: any) {
    return NextResponse.json({
      authenticated: false,
    });
  }
}
