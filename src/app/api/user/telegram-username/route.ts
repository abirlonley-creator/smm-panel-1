import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const telegramSchema = z.object({
  telegramUsername: z
    .string()
    .trim()
    .transform((v) => v.replace(/^@+/, ""))
    .refine(
      (v) => /^[a-zA-Z0-9_]{5,32}$/.test(v),
      "Enter a valid Telegram username (5–32 characters: letters, numbers, underscores). Fake usernames will result in a ban."
    ),
});

export async function POST(request: Request) {
  const session = await getAuthSession(request);
  if (!session.authenticated || !session.user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = telegramSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid Telegram username." },
        { status: 400 }
      );
    }

    const formatted = `@${parsed.data.telegramUsername}`;
    await prisma.user.update({
      where: { id: session.user.id },
      data: { telegramUsername: formatted },
    });

    await prisma.auditLog.create({
      data: {
        action: "USER_TELEGRAM_SET",
        actor: session.user.username,
        userId: session.user.id,
        details: `User @${session.user.username} linked Telegram ${formatted}`,
      },
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      telegramUsername: formatted,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save Telegram username." },
      { status: 500 }
    );
  }
}
