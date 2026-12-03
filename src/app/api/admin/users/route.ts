import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getAdminSession(request);
  if (!session.authenticated) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const search = url.searchParams.get("search")?.trim() || "";
    const filter = url.searchParams.get("filter") || "ALL";

    // 1. If an Order ID or Order Ref was searched, find which user placed it first
    let matchedUserIdByOrder: string | null = null;
    if (search) {
      const orderMatch = await prisma.order.findFirst({
        where: {
          OR: [
            { orderRef: { contains: search, mode: "insensitive" } },
            { id: { contains: search, mode: "insensitive" } },
            { providerOrderId: { contains: search, mode: "insensitive" } },
          ],
        },
        select: { userId: true },
      });

      if (orderMatch?.userId) {
        matchedUserIdByOrder = orderMatch.userId;
      } else {
        const engOrderMatch = await prisma.engagementOrder.findFirst({
          where: {
            OR: [
              { orderRef: { contains: search, mode: "insensitive" } },
              { id: { contains: search, mode: "insensitive" } },
            ],
          },
          select: { userId: true },
        });
        if (engOrderMatch?.userId) {
          matchedUserIdByOrder = engOrderMatch.userId;
        }
      }
    }

    // 2. Build Prisma where clause (exclude orphaned ghost accounts with 0 passkeys/sessions)
    const whereClause: any = {};

    if (matchedUserIdByOrder) {
      whereClause.id = matchedUserIdByOrder;
    } else if (search) {
      const cleanSearch = search.replace(/^@/, "");
      whereClause.OR = [
        { username: { contains: cleanSearch, mode: "insensitive" } },
        { name: { contains: cleanSearch, mode: "insensitive" } },
        { telegramUsername: { contains: cleanSearch, mode: "insensitive" } },
        { id: { contains: cleanSearch, mode: "insensitive" } },
        { passkeys: { some: { label: { contains: cleanSearch, mode: "insensitive" } } } },
        { orders: { some: { orderRef: { contains: cleanSearch, mode: "insensitive" } } } },
        { engagementOrders: { some: { orderRef: { contains: cleanSearch, mode: "insensitive" } } } },
      ];
    } else {
      // Show genuine accounts: admin, any wallet activity, orders, sessions, or passkeys
      // This catches users who registered with username/password and made deposits
      whereClause.OR = [
        { role: "ADMIN" },
        { passkeys: { some: {} } },
        { sessions: { some: {} } },
        { orders: { some: {} } },
        { engagementOrders: { some: {} } },
        { deposits: { some: {} } },
        { walletTransactions: { some: {} } },
        { walletBalance: { gt: 0 } },
      ];
    }

    // 3. Fetch Users with Sessions, Orders, Transactions, and Passkeys
    const users = await prisma.user.findMany({
      where: whereClause,
      include: {
        passkeys: {
          select: {
            id: true,
            label: true,
            role: true,
            status: true,
            expiresAt: true,
            durationDays: true,
            lastUsedAt: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
        sessions: {
          select: {
            id: true,
            expiresAt: true,
            lastActivityAt: true,
            createdAt: true,
          },
          orderBy: { lastActivityAt: "desc" },
          take: 5,
        },
        orders: {
          select: {
            id: true,
            orderRef: true,
            serviceId: true,
            service: { select: { name: true, platform: true, ratePer1000: true } },
            targetUrl: true,
            requestedQuantity: true,
            submittedQuantity: true,
            deliveredQuantity: true,
            refundedAmount: true,
            totalCost: true,
            status: true,
            isScheduled: true,
            scheduleMode: true,
            providerOrderId: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: 25,
        },
        engagementOrders: {
          select: {
            id: true,
            orderRef: true,
            platform: true,
            targetUrl: true,
            baseViews: true,
            deliveredViews: true,
            totalCost: true,
            refundedAmount: true,
            status: true,
            durationHours: true,
            createdAt: true,
            runs: {
              select: {
                quantity: true,
                cost: true,
                engagementType: true,
                status: true,
                service: { select: { ratePer1000: true } },
              },
              take: 50,
            },
          },
          orderBy: { createdAt: "desc" },
          take: 25,
        },
        walletTransactions: {
          select: {
            id: true,
            type: true,
            amount: true,
            balanceAfter: true,
            referenceId: true,
            description: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: 20,
        },
        deposits: {
          select: {
            id: true,
            depositRef: true,
            inrAmount: true,
            usdtAmount: true,
            txnId: true,
            status: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: 20,
        },
      },
      orderBy: { createdAt: "desc" },
      take: 5000,
    });

    const now = Date.now();

    // 4. Transform into rich simplified live situation items
    const formattedUsers = users.map((u) => {
      // Primary name from real VIP passkey label (exclude internal auth labels) or username
      const primaryPasskey = u.passkeys[0];
      const realVipPasskey = u.passkeys.find(
        (pk) => pk.label !== "Account Password" && pk.label !== "Google Account Sign-In"
      );
      let displayName = (u as any).name?.trim() || realVipPasskey?.label?.trim() || u.username;
      if (displayName.toLowerCase() === "sakib") displayName = "Sakib";
      if (displayName.toLowerCase() === "flex") displayName = "Flex";
      if (displayName.toLowerCase() === "john") displayName = "John";

      // Activity analysis
      const mostRecentSession = u.sessions[0];
      const lastActivityTime = mostRecentSession
        ? new Date(mostRecentSession.lastActivityAt).getTime()
        : primaryPasskey?.lastUsedAt
        ? new Date(primaryPasskey.lastUsedAt).getTime()
        : new Date(u.createdAt).getTime();

      const msSinceActive = now - lastActivityTime;
      const isOnline = msSinceActive <= 15 * 60 * 1000; // active in last 15 min
      const isActiveToday = msSinceActive <= 24 * 60 * 60 * 1000; // active in last 24h
      const hasActiveSession = u.sessions.some((s) => new Date(s.expiresAt).getTime() > now);

      let activityStatus: "ONLINE" | "RECENT" | "IDLE" | "OFFLINE" = "OFFLINE";
      if (isOnline) {
        activityStatus = "ONLINE";
      } else if (isActiveToday || hasActiveSession) {
        activityStatus = "RECENT";
      } else if (msSinceActive <= 7 * 24 * 60 * 60 * 1000) {
        activityStatus = "IDLE";
      }

      // Consolidate standard & engagement orders
      const standardOrders = u.orders.map((o) => ({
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

      const engagementOrders = u.engagementOrders.map((eo) => ({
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

      // Calculate live breakdown metrics
      const activeOrders = allOrders.filter(
        (o) =>
          o.status === "PENDING" ||
          o.status === "PROCESSING" ||
          o.status === "SCHEDULED" ||
          o.status === "PAUSED"
      );
      const completedOrders = allOrders.filter((o) => o.status === "COMPLETED");
      const cancelledOrders = allOrders.filter(
        (o) => o.status === "CANCELLED" || o.status === "FAILED"
      );
      const refundedOrders = allOrders.filter((o) => o.isRefunded);

      const totalRefundedAmount = allOrders.reduce(
        (sum, o) => sum + (o.refundedAmount || 0),
        0
      );
      const totalSpent = allOrders.reduce((sum, o) => sum + (o.totalCost || 0), 0);

      // Real wholesale cost calculation from direct SMM & engagement runs
      let userUpstreamCost = 0;
      for (const o of u.orders) {
        if (o.status !== "FAILED" && o.status !== "CANCELLED") {
          const qty = o.deliveredQuantity || o.submittedQuantity || 0;
          const srvRate = o.service?.ratePer1000 || 0;
          userUpstreamCost += (qty / 1000) * srvRate;
        }
      }
      for (const eo of u.engagementOrders) {
        for (const r of eo.runs) {
          if (r.status === "sent" || r.status === "confirmed") {
            let wholesaleRate = r.service?.ratePer1000 ?? 2.23;
            if (r.engagementType === "likes") wholesaleRate = r.service?.ratePer1000 ?? 0.88;
            else if (r.engagementType === "saves" || r.engagementType === "shares") wholesaleRate = r.service?.ratePer1000 ?? 0.22;
            else if (r.engagementType === "comments") wholesaleRate = r.service?.ratePer1000 ?? 5.0;
            userUpstreamCost += (r.quantity / 1000) * wholesaleRate;
          }
        }
      }

      const userRevenue = Math.max(0, totalSpent - totalRefundedAmount);
      const userProfit = userRevenue - userUpstreamCost;
      const userMargin = userRevenue > 0 ? (userProfit / userRevenue) * 100 : 0;

      // Refund transactions count and amount from wallet
      const refundTransactions = u.walletTransactions.filter(
        (t) => t.type === "REFUND" || t.description.toLowerCase().includes("refund")
      );

      return {
        id: u.id,
        username: u.username,
        telegramUsername: u.telegramUsername,
        name: displayName,
        role: u.role,
        status: u.status,
        walletBalance: u.walletBalance,
        createdAt: u.createdAt,
        activity: {
          status: activityStatus,
          isOnline,
          isActiveToday,
          hasActiveSession,
          lastActivityAt: new Date(lastActivityTime).toISOString(),
          sessionsCount: u.sessions.length,
        },
        passkey: primaryPasskey
          ? {
              label: primaryPasskey.label,
              expiresAt: primaryPasskey.expiresAt,
              status: primaryPasskey.status,
            }
          : null,
        liveMetrics: {
          totalOrders: allOrders.length,
          activeCount: activeOrders.length,
          completedCount: completedOrders.length,
          cancelledCount: cancelledOrders.length,
          refundedCount: refundedOrders.length || refundTransactions.length,
          totalRefundedAmount,
          totalSpent,
          revenue: Number(userRevenue.toFixed(2)),
          upstreamCost: Number(userUpstreamCost.toFixed(2)),
          profit: Number(userProfit.toFixed(2)),
          marginPercent: Number(userMargin.toFixed(1)),
          transactionCount: u.walletTransactions.length,
          depositCount: u.deposits.length,
        },
        orders: allOrders,
        transactions: u.walletTransactions,
        deposits: u.deposits,
      };
    });

    // Apply optional status filters
    let filteredUsers = formattedUsers;
    if (filter === "ACTIVE_USERS") {
      filteredUsers = formattedUsers.filter(
        (u) => u.activity.isOnline || u.activity.isActiveToday || u.activity.hasActiveSession
      );
    } else if (filter === "ACTIVE_ORDERS") {
      filteredUsers = formattedUsers.filter((u) => u.liveMetrics.activeCount > 0);
    } else if (filter === "CANCELLED_REFUNDED") {
      filteredUsers = formattedUsers.filter(
        (u) => u.liveMetrics.cancelledCount > 0 || u.liveMetrics.refundedCount > 0
      );
    } else if (filter === "HAS_BALANCE") {
      filteredUsers = formattedUsers.filter((u) => u.walletBalance > 0);
    }

    // Customer-only breakdown vs Admin
    const customerUsers = formattedUsers.filter((u) => u.role === "USER");
    const adminUsers = formattedUsers.filter((u) => u.role === "ADMIN");

    // Global counts for top summary bar (Customer balances and orders strictly track real users)
    const globalStats = {
      totalUsers: customerUsers.length,
      totalCustomers: customerUsers.length,
      totalAdmins: adminUsers.length,
      activeUsers: formattedUsers.filter((u) => u.activity.isOnline || u.activity.isActiveToday).length,
      usersWithActiveOrders: customerUsers.filter((u) => u.liveMetrics.activeCount > 0).length,
      usersWithRefunds: customerUsers.filter((u) => u.liveMetrics.refundedCount > 0).length,
      totalBalances: customerUsers.reduce((sum, u) => sum + (u.walletBalance || 0), 0),
      totalRefunds: customerUsers.reduce((sum, u) => sum + (u.liveMetrics.totalRefundedAmount || 0), 0),
    };

    return NextResponse.json({
      success: true,
      users: filteredUsers,
      stats: globalStats,
      searchedOrderUserFound: Boolean(matchedUserIdByOrder),
    });
  } catch (error: any) {
    console.error("[ADMIN_USERS_API] Error retrieving users:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to retrieve users" },
      { status: 500 }
    );
  }
}
