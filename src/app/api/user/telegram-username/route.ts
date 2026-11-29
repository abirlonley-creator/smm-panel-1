import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Please enter your name (at least 2 characters).")
    .max(60, "Name must be under 60 characters."),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Account username must be at least 3 characters.")
    .max(30, "Account username must be under 30 characters.")
    .regex(/^[a-z0-9_]+$/, "Account username can only contain letters, numbers, and underscores.")
    .optional(),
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
    const parsed = profileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid profile details." },
        { status: 400 }
      );
    }

    const { name, username, telegramUsername } = parsed.data;
    const formattedTg = `@${telegramUsername}`;
    const updates: any = {
      name,
      telegramUsername: formattedTg,
    };

    if (username && username !== session.user.username) {
      const conflict = await prisma.user.findUnique({ where: { username } });
      if (conflict && conflict.id !== session.user.id) {
        return NextResponse.json(
          { success: false, error: `Username "@${username}" is already taken. Please choose another.` },
          { status: 409 }
        );
      }
      updates.username = username;
    }

    const updated = await prisma.user.update({
      where: { id: session.user.id },
      data: updates,
      select: { id: true, name: true, username: true, telegramUsername: true },
    });

    await prisma.auditLog.create({
      data: {
        action: "USER_PROFILE_COMPLETED",
        actor: updated.username,
        userId: session.user.id,
        details: `Completed profile: Name="${updated.name}", Username=@${updated.username}, Telegram=${updated.telegramUsername}`,
      },
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      user: updated,
      telegramUsername: updated.telegramUsername,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save profile details." },
      { status: 500 }
    );
  }
}
