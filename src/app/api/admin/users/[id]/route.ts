import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/session";
import { requireAdminPermission } from "@/lib/auth/admin-permissions";
import { isMasterAdmin } from "@/lib/auth/master-admin";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

export const dynamic = "force-dynamic";

const patchUserSchema = z.object({
  username: z.string().min(2).max(40).optional(),
  name: z.string().min(2).max(60).optional(),
  telegramUsername: z.string().max(40).optional(),
  role: z.enum(["USER", "ADMIN"]).optional(),
  status: z.enum(["ACTIVE", "DISABLED", "REVOKED", "EXPIRED", "BANNED"]).optional(),
  walletBalance: z.number().min(0).optional(),
  adjustmentNote: z.string().optional(),
});

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const session = await getAdminSession(request);
  if (!session.authenticated) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const userId = params.id;
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        passkeys: {
          orderBy: { createdAt: "desc" },
        },
        orders: {
          include: {
            service: { select: { name: true, platform: true } },
          },
          orderBy: { createdAt: "desc" },
        },
        engagementOrders: {
          orderBy: { createdAt: "desc" },
        },
        walletTransactions: {
          orderBy: { createdAt: "desc" },
        },
        deposits: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
    }

    const realVipPasskey = user.passkeys.find(
      (pk) => pk.label !== "Account Password" && pk.label !== "Google Account Sign-In"
    );
    const displayName = (user as any).name?.trim() || realVipPasskey?.label?.trim() || user.username;

    // Consolidate standard and engagement orders
    const standardOrders = user.orders.map((o) => ({
      id: o.id,
      orderRef: o.orderRef,
      type: "STANDARD" as const,
      serviceName: o.service?.name || "Direct SMM Service",
      platform: o.service?.platform || "General",
      targetUrl: o.targetUrl,
      requestedQuantity: o.requestedQuantity,
      deliveredQuantity: o.deliveredQuantity,
      totalCost: o.totalCost,
      refundedAmount: o.refundedAmount,
      isRefunded: o.refundedAmount > 0 || o.status === "REFUNDED",
      status: o.status,
      isScheduled: o.isScheduled,
      scheduleMode: o.scheduleMode,
      providerOrderId: o.providerOrderId,
      createdAt: o.createdAt,
    }));

    const engagementOrders = user.engagementOrders.map((eo) => ({
      id: eo.id,
      orderRef: eo.orderRef,
      type: "ENGAGEMENT" as const,
      serviceName: `TikTok Organic S-Curve (${eo.baseViews.toLocaleString()} Views)`,
      platform: eo.platform || "TikTok",
      targetUrl: eo.targetUrl,
      requestedQuantity: eo.baseViews,
      deliveredQuantity: eo.deliveredViews,
      totalCost: eo.totalCost,
      refundedAmount: eo.refundedAmount,
      isRefunded: eo.refundedAmount > 0 || eo.status === "CANCELLED",
      status: eo.status,
      isScheduled: true,
      scheduleMode: "ORGANIC_ENGAGEMENT",
      providerOrderId: null,
      createdAt: eo.createdAt,
    }));

    const allOrders = [...standardOrders, ...engagementOrders].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        telegramUsername: user.telegramUsername,
        name: displayName,
        role: user.role,
        status: user.status,
        walletBalance: user.walletBalance,
        createdAt: user.createdAt,
        passkeys: user.passkeys,
      },
      orders: allOrders,
      transactions: user.walletTransactions,
      deposits: user.deposits,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to load user profile" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  const perm = await requireAdminPermission(request, "canManageUsers");
  if (!perm.allowed) {
    return NextResponse.json({ success: false, error: perm.error }, { status: perm.status });
  }
  const session = perm.session;

  const userId = params.id;
  try {
    const body = await request.json();
    const parsed = patchUserSchema.parse(body);

    const existingUser = await prisma.user.findUnique({
      where: { id: userId },
      include: { passkeys: true },
    });

    if (!existingUser) {
      return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
    }

    const updates: any = {};

    // 1. Username update
    if (parsed.username && parsed.username.trim() !== existingUser.username) {
      const cleanUsername = parsed.username.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
      const conflict = await prisma.user.findUnique({
        where: { username: cleanUsername },
      });
      if (conflict && conflict.id !== userId) {
        return NextResponse.json(
          { success: false, error: `Username @${cleanUsername} is already taken.` },
          { status: 400 }
        );
      }
      updates.username = cleanUsername;
    }

    // 2. Role update (preserves balance, display name, and username) — Master Admin only
    if (parsed.role && parsed.role !== existingUser.role) {
      if (!perm.isMaster) {
        return NextResponse.json(
          { success: false, error: "Forbidden: Only the Master Admin can promote or demote roles." },
          { status: 403 }
        );
      }
      if (isMasterAdmin(existingUser)) {
        return NextResponse.json(
          { success: false, error: "Cannot change role of the Master Admin account." },
          { status: 400 }
        );
      }
      if (parsed.role === "USER" && session.user?.id === userId) {
        return NextResponse.json(
          { success: false, error: "You cannot demote your own currently active admin account." },
          { status: 400 }
        );
      }
      updates.role = parsed.role;
    }

    // 3. Status update (Ban / Unban restricted to Super Admin)
    if (parsed.status) {
      const isBanAction = parsed.status === "BANNED" || existingUser.status === "BANNED";
      if (isBanAction && !isMasterAdmin(session.user)) {
        return NextResponse.json(
          { success: false, error: "Forbidden: Only Super Admin (abir90) can ban or unban users." },
          { status: 403 }
        );
      }
      if (isMasterAdmin(existingUser) && parsed.status !== "ACTIVE") {
        return NextResponse.json(
          { success: false, error: "Forbidden: Cannot ban or disable the Super Admin account." },
          { status: 403 }
        );
      }
      updates.status = parsed.status;
      if (parsed.status === "BANNED") {
        // Immediately revoke all active sessions for the banned user
        await prisma.session.deleteMany({ where: { userId } }).catch(() => {});
        await prisma.auditLog.create({
          data: {
            action: "USER_BANNED",
            actor: session.label || session.user?.username || "admin",
            userId,
            details: `Banned user @${existingUser.username} (Telegram: ${existingUser.telegramUsername || "none"})`,
          },
        }).catch(() => {});
      } else if (existingUser.status === "BANNED" && parsed.status === "ACTIVE") {
        await prisma.auditLog.create({
          data: {
            action: "USER_UNBANNED",
            actor: session.label || session.user?.username || "admin",
            userId,
            details: `Unbanned user @${existingUser.username}`,
          },
        }).catch(() => {});
      }
    }

    if (typeof parsed.telegramUsername === "string") {
      const cleanTg = parsed.telegramUsername.trim().replace(/^@/, "");
      updates.telegramUsername = cleanTg ? `@${cleanTg}` : null;
    }

    // 3. Balance adjustment with audit transaction record
    if (typeof parsed.walletBalance === "number" && parsed.walletBalance !== existingUser.walletBalance) {
      const diff = parsed.walletBalance - existingUser.walletBalance;
      updates.walletBalance = parsed.walletBalance;

      await prisma.walletTransaction.create({
        data: {
          userId,
          type: diff >= 0 ? "CREDIT" : "DEBIT",
          amount: Math.abs(diff),
          balanceAfter: parsed.walletBalance,
          referenceId: `ADMIN-ADJ-${Date.now().toString(36).toUpperCase()}`,
          description: parsed.adjustmentNote || `Admin manual balance adjustment by ${session.label || "Admin"}`,
        },
      });
    }

    // Apply User updates
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: updates,
    });

    // Keep passkey roles synced when role changes (without altering label/name)
    if (parsed.role && parsed.role !== existingUser.role) {
      await prisma.passkey.updateMany({
        where: { userId },
        data: { role: parsed.role },
      });
      await prisma.auditLog.create({
        data: {
          action: "USER_ROLE_UPDATED",
          actor: session.label || session.user?.username || "admin",
          userId,
          details: JSON.stringify({
            username: updatedUser.username,
            fromRole: existingUser.role,
            toRole: parsed.role,
            walletBalance: updatedUser.walletBalance,
          }),
        },
      }).catch(() => {});
    }

    // 4. Update Name in Passkey if provided
    if (parsed.name && parsed.name.trim()) {
      if (existingUser.passkeys.length > 0) {
        await prisma.passkey.update({
          where: { id: existingUser.passkeys[0].id },
          data: { label: parsed.name.trim() },
        });
      }
    }

    return NextResponse.json({
      success: true,
      user: updatedUser,
      message: "User profile updated successfully.",
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to update user" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  const session = await getAdminSession(request);
  if (!session.authenticated || !session.user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  if (!isMasterAdmin(session.user)) {
    return NextResponse.json(
      { success: false, error: "Forbidden: Only Super Admin (abir90) can permanently delete users." },
      { status: 403 }
    );
  }

  const userId = params.id;
  try {
    const targetUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, role: true },
    });

    if (!targetUser) {
      return NextResponse.json({ success: false, error: "User not found" }, { status: 404 });
    }

    if (isMasterAdmin(targetUser)) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Cannot delete the Super Admin account." },
        { status: 403 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.session.deleteMany({ where: { userId } });
      await tx.passkey.deleteMany({ where: { userId } });
      await tx.adminPermission.deleteMany({ where: { userId } });
      await tx.userPreference.deleteMany({ where: { userId } });
      await tx.userProviderConnection.deleteMany({ where: { userId } });
      await tx.userEngagementMapping.deleteMany({ where: { userId } });
      await tx.favourite.deleteMany({ where: { userId } });
      await tx.favouritesSnapshot.deleteMany({ where: { userId } });
      await tx.walletTransaction.deleteMany({ where: { userId } });
      await tx.paymentDeposit.deleteMany({ where: { userId } });
      await tx.engagementOrder.deleteMany({ where: { userId } });
      await tx.order.deleteMany({ where: { userId } });
      await tx.scheduledOrderJob.deleteMany({ where: { userId } });
      await tx.comboExecution.deleteMany({ where: { userId } });
      await tx.combo.deleteMany({ where: { userId } });
      await tx.bulkBatch.deleteMany({ where: { userId } });
      await tx.monitoringSession.deleteMany({ where: { userId } });
      await tx.userApiLog.deleteMany({ where: { userId } });
      await tx.userApiKey.deleteMany({ where: { userId } });
      await tx.auditLog.deleteMany({ where: { userId } });
      await tx.user.delete({ where: { id: userId } });
    });

    await prisma.auditLog.create({
      data: {
        action: "USER_DELETED",
        actor: session.label || session.user.username || "admin",
        details: `Permanently deleted user @${targetUser.username} (${targetUser.id})`,
      },
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      message: `User @${targetUser.username} permanently deleted.`,
    });
  } catch (error: any) {
    console.error("[ADMIN_USER_DELETE_ERROR]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to delete user" },
      { status: 500 }
    );
  }
}
