import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveProvider } from "@/lib/provider/adapter";
import { getDashboardConfig, computeUserRatePer1000Inr } from "@/lib/dashboard/dashboard-config";
import { getAuthSession } from "@/lib/auth/session";
import { isMasterAdmin } from "@/lib/auth/master-admin";
import { calculateGrowthPlan } from "@/lib/scheduler/calculator";
import { ScheduleMode } from "@/lib/types";
import { generateDripFeedSequence } from "@/lib/orders/drip-feed-randomizer";
import { recordAdminAlert } from "@/lib/engagement/alert-service";
import { getMaintenanceState } from "@/lib/maintenance/maintenance-service";
import { refreshProviderBalanceIfLow, isProviderBalanceInsufficient } from "@/lib/provider/live-balance";
import { z } from "zod";

const createOrderSchema = z.object({
  serviceId: z.string().min(1, "Service ID is required"),
  targetUrl: z.string().url("A valid target URL is required"),
  requestedQuantity: z.number().int().positive("Quantity must be greater than 0").optional().default(100),
  scheduleMode: z
    .enum([
      "INSTANT",
      "DRIP_FEED",
      "EVEN_DRIP",
      "FRONT_LOADED",
      "GRADUAL_RAMP",
      "CUSTOM",
      "SLOW_BURN",
      "TEST_BATCH_BREAKOUT",
      "EVENING_SURGE",
      "VIRAL_SPIKE",
      "FRONT_LOADED_DECAY",
      "DOUBLE_WAVE",
      "HEARTBEAT",
      "LATE_ROCKET",
      "SLEEPER_HIT",
      "LONG_TAIL",
    ])
    .default("INSTANT"),
  dripMinQuantity: z.number().int().positive().optional(),
  dripMaxQuantity: z.number().int().positive().optional(),
  dripRuns: z.number().int().min(1).max(100).optional(),
  dripIntervalMinutes: z.number().int().min(1).max(10080).optional(),
  customRunQuantities: z.array(z.number().int().positive()).optional(),
  providerId: z.string().optional(),
  timingMode: z.enum(["MODE_A", "MODE_B", "CUSTOM"]).optional().default("MODE_B"),
  stepsCount: z.number().int().min(1).max(30).optional().default(1),
  intervalMinutes: z.number().int().min(5).max(10080).optional().default(60),
  totalDurationMinutes: z.number().int().positive().optional(),
  customStepQuantities: z.array(z.number().int().positive()).optional(),
  customIntervals: z.array(z.number().int().nonnegative()).optional(),
  seed: z.number().int().optional(),
  smoothness: z.number().min(0).max(100).optional(),
  spikeIntensity: z.enum(["off", "low", "medium", "high"]).optional(),
});

export async function POST(request: Request) {
  try {
    const session = await getAuthSession(request);
    const maintenance = await getMaintenanceState();
    if (maintenance.enabled && session?.user?.role !== "ADMIN") {
      return NextResponse.json(
        {
          success: false,
          underMaintenance: true,
          error: "Currently we're updating the website. Please hold on for a moment while admin completes updates. Your existing orders remain actively delivering.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = createOrderSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues.map((i) => i.message).join(", "),
        },
        { status: 400 }
      );
    }

    const {
      serviceId,
      requestedQuantity,
      scheduleMode,
      timingMode,
      stepsCount,
      intervalMinutes,
      totalDurationMinutes,
      customStepQuantities,
      customIntervals,
    } = parsed.data;

    let targetUrl = parsed.data.targetUrl.trim();
    if (targetUrl.includes("vt.tiktok.com") || targetUrl.includes("vm.tiktok.com")) {
      try {
        const { resolveTargetUrl } = await import("@/lib/urls/tiktok-resolver");
        const resolved = await resolveTargetUrl(targetUrl);
        if (resolved?.normalizedUrl) {
          targetUrl = resolved.normalizedUrl;
        }
      } catch (err: any) {
        console.warn("[ORDERS] URL resolution warning:", err?.message);
      }
    }

    // Fetch verified service
    const service = await prisma.service.findUnique({
      where: { id: serviceId },
    });

    if (!service || !service.active) {
      return NextResponse.json(
        { success: false, error: "The selected service is currently unavailable." },
        { status: 400 }
      );
    }

    // Validate quantities strictly against service rules for standard/scheduled orders
    if (scheduleMode !== "DRIP_FEED") {
      if (requestedQuantity < service.minQuantity) {
        return NextResponse.json(
          {
            success: false,
            error: `Minimum allowed order quantity for this service is ${service.minQuantity.toLocaleString()}.`,
          },
          { status: 400 }
        );
      }

      if (requestedQuantity > service.maxQuantity) {
        return NextResponse.json(
          {
            success: false,
            error: `Maximum allowed order quantity for this service is ${service.maxQuantity.toLocaleString()}.`,
          },
          { status: 400 }
        );
      }
    }

    if (!session.authenticated || !session.user) {
      return NextResponse.json(
        { success: false, error: "Authentication required to place orders." },
        { status: 401 }
      );
    }
    const userId = session.user.id;
    const isMaster = isMasterAdmin(session.user);

    // -----------------------------------------------------------------------
    // Resolve Chosen Provider Connection & Ownership Guard
    // Only Master Admin uses personal upstream provider connections.
    // Regular users & co-admins ALWAYS pay from their real INR walletBalance.
    // -----------------------------------------------------------------------
    const userConnections = isMaster
      ? await prisma.userProviderConnection.findMany({
          where: { userId, active: true },
          orderBy: { createdAt: "asc" },
        })
      : [];

    let providerConnection = null;
    if (parsed.data.providerId) {
      providerConnection = userConnections.find((c) => c.id === parsed.data.providerId) || null;
    }
    if (!providerConnection && (service.userProviderId || service.providerId)) {
      const sProvId = service.userProviderId || service.providerId;
      providerConnection = userConnections.find((c) => c.id === sProvId) || null;
    }
    if (!providerConnection && service.providerEndpoint && service.providerEndpoint !== "mock") {
      providerConnection = userConnections.find((c) => c.apiUrl.trim() === service.providerEndpoint?.trim()) || null;
    }
    if (!providerConnection) {
      const pref = await prisma.userPreference.findUnique({ where: { userId } });
      if (pref?.activeProviderId) {
        providerConnection = userConnections.find((c) => c.id === pref.activeProviderId) || null;
      }
    }
    if (!providerConnection && userConnections.length > 0) {
      providerConnection = userConnections[0];
    }

    // Ownership check: for admins with custom provider endpoints, ensure service matches connected provider
    if (session.user.role === "ADMIN" && service.providerEndpoint && service.providerEndpoint !== "mock" && !service.isMock && userConnections.length > 0) {
      const allowedEndpoints = new Set(userConnections.map((c) => c.apiUrl.trim()));
      if (!allowedEndpoints.has(service.providerEndpoint.trim())) {
        return NextResponse.json(
          {
            success: false,
            error:
              "The selected service does not belong to any of your connected API providers. Please select a service from your connected providers.",
          },
          { status: 403 }
        );
      }
    }

    // Non-admin users: enforce admin-selected service allowlist and apply currency conversion + profit %
    if (session.user.role !== "ADMIN") {
      const dashboardConfig = await getDashboardConfig();
      if (!dashboardConfig.enabledServiceIds.includes(service.id)) {
        return NextResponse.json(
          {
            success: false,
            error: "This service is not enabled for user orders.",
          },
          { status: 403 }
        );
      }
      service.ratePer1000 = computeUserRatePer1000Inr(
        service.ratePer1000,
        providerConnection?.currency,
        dashboardConfig
      );
    }

    const unitCost = service.ratePer1000 / 1000;
    const orderRef = `SMM-${Math.floor(100000 + Math.random() * 900000)}`;

    const { adapter, config: providerConfig } = await getActiveProvider(
      userId,
      providerConnection?.id
    );
    const targetProviderServiceId = service.providerServiceId || service.externalId;

    // Resolve legacy provider ID only if it exists in the Provider table, else null
    // (UserProviderConnection is tracked via service.userProviderId; Order.providerId has foreign key to Provider)
    let legacyProviderId: string | null = null;
    if (service.providerId) {
      const leg = await prisma.provider.findUnique({
        where: { id: service.providerId },
        select: { id: true },
      });
      if (leg) legacyProviderId = leg.id;
    }

    // Fetch user (for optional local wallet records)
    const user = await prisma.user.findUnique({ where: { id: userId } });
    const currentBalance = user?.walletBalance ?? 0;

    // Case 0: Working Drip Feed Order (Supports Uniform, Min-Max Random Range, and Custom Run Quantities)
    if (scheduleMode === "DRIP_FEED") {
      const interval = parsed.data.dripIntervalMinutes && parsed.data.dripIntervalMinutes >= 1 ? parsed.data.dripIntervalMinutes : 60;
      let runQuantities: number[] = [];

      if (Array.isArray(parsed.data.customRunQuantities) && parsed.data.customRunQuantities.length > 0) {
        runQuantities = parsed.data.customRunQuantities;
      } else {
        const runs = parsed.data.dripRuns && parsed.data.dripRuns >= 1 ? parsed.data.dripRuns : 5;
        runQuantities = Array(runs).fill(requestedQuantity);
      }

      const runs = runQuantities.length;

      // Validate every run quantity against service limits
      for (let i = 0; i < runs; i++) {
        const q = runQuantities[i];
        if (q < service.minQuantity) {
          return NextResponse.json(
            {
              success: false,
              error: `Run #${i + 1} quantity (${q.toLocaleString()}) is below service minimum of ${service.minQuantity.toLocaleString()}.`,
            },
            { status: 400 }
          );
        }
        if (q > service.maxQuantity) {
          return NextResponse.json(
            {
              success: false,
              error: `Run #${i + 1} quantity (${q.toLocaleString()}) exceeds service maximum of ${service.maxQuantity.toLocaleString()}.`,
            },
            { status: 400 }
          );
        }
      }

      const totalQuantity = runQuantities.reduce((sum, q) => sum + q, 0);
      const totalCharge = Number(((totalQuantity / 1000) * service.ratePer1000).toFixed(4));

      // Enforce wallet balance for all non-master users (no mock/free drip-feed orders)
      if (!isMaster && currentBalance < totalCharge) {
        const needed = Number((totalCharge - currentBalance).toFixed(2));
        return NextResponse.json(
          {
            success: false,
            error: `Insufficient wallet balance. This drip feed order costs ₹${totalCharge.toFixed(2)}, but your wallet has ₹${currentBalance.toFixed(2)}. Please add funds to your wallet.`,
            required: totalCharge,
            currentBalance,
            needed,
          },
          { status: 402 }
        );
      }

      // Validate provider balance (refresh live from upstream if cached DB balance looks low)
      await refreshProviderBalanceIfLow(providerConnection, totalCharge);
      if (isProviderBalanceInsufficient(providerConnection, totalCharge) && providerConnection && providerConnection.balance !== null) {
        // Record High Priority Admin Alert (Lights up Red 1 in Admin Panel)
        await recordAdminAlert({
          severity: "high",
          type: "insufficient_balance",
          providerId: providerConnection.id,
          providerName: providerConnection.name,
          userId,
          reason: `Admin provider "${providerConnection.name}" has run out of balance (${providerConnection.currency} ${providerConnection.balance.toFixed(2)}). User tried to place order for service "${service.name}".`,
        }).catch(() => {});

        return NextResponse.json(
          {
            success: false,
            error: "Admin has run out of balance in the upstream provider.",
            isAdminOutOfBalance: true,
            providerName: "Fulfillment Network",
            canNotifyAdmin: true,
            supportUrl: "https://t.me/Ghostfinds",
            message: "Admin fulfillment balance is currently being refilled. Your account balance was NOT charged. Please tap Notify Admin or contact Telegram support.",
          },
          { status: 503 }
        );
      }

      const allEqual = runQuantities.every((q) => q === runQuantities[0]);

      let providerOrderId: string | null = null;
      let isNativeDrip = false;

      // If all run quantities are equal, attempt provider native drip feed
      if (allEqual) {
        const providerRes = await adapter.createOrder({
          serviceExternalId: targetProviderServiceId,
          targetUrl,
          quantity: runQuantities[0],
          runs,
          interval,
        });

        if (providerRes.success && providerRes.providerOrderId) {
          providerOrderId = String(providerRes.providerOrderId);
          isNativeDrip = true;
        }
      }

      // If quantities vary (Min-Max randomized) or native drip feed is unsupported, submit Run 1 immediately
      if (!isNativeDrip) {
        const run1Res = await adapter.createOrder({
          serviceExternalId: targetProviderServiceId,
          targetUrl,
          quantity: runQuantities[0],
        });

        if (run1Res.success && run1Res.providerOrderId) {
          providerOrderId = String(run1Res.providerOrderId);
          isNativeDrip = false;
        } else {
          return NextResponse.json(
            {
              success: false,
              error:
                run1Res.error ||
                "Provider rejected order placement. Please verify service ID and link.",
            },
            { status: 422 }
          );
        }
      }

      // Record in database
      const now = new Date();
      const order = await prisma.$transaction(async (tx) => {
        // Master Admin uses provider API balance — no wallet deduction
        if (!isMaster && totalCharge > 0) {
          const debited = totalCharge; // Always deduct full cost (balance validated above)
          const newBal = Number((currentBalance - debited).toFixed(2));
          await tx.user.update({
            where: { id: userId },
            data: { walletBalance: newBal },
          });
          await tx.walletTransaction.create({
            data: {
              userId,
              type: "DEBIT",
              amount: -debited,
              balanceAfter: newBal,
              referenceId: orderRef,
              description: `Drip Feed order ${orderRef} (${runs} runs, total ${totalQuantity} units)`,
            },
          });
        }

        const newOrder = await tx.order.create({
          data: {
            orderRef,
            serviceId: service.id,
            providerId: legacyProviderId,
            targetUrl,
            requestedQuantity: totalQuantity,
            submittedQuantity: isNativeDrip ? totalQuantity : runQuantities[0],
            deliveredQuantity: 0,
            remainingQuantity: isNativeDrip ? totalQuantity : totalQuantity - runQuantities[0],
            failedQuantity: 0,
            unitCost,
            totalCost: totalCharge,
            isScheduled: true,
            scheduleMode: "DRIP_FEED",
            status: "PROCESSING",
            providerOrderId,
            userId,
          },
        });

        // Create individual drip feed run entries
        for (let i = 0; i < runs; i++) {
          const runQty = runQuantities[i];
          const scheduledAt = new Date(now.getTime() + i * interval * 60 * 1000);
          const runCost = Number(((runQty / 1000) * service.ratePer1000).toFixed(4));

          await tx.dripFeedRun.create({
            data: {
              orderId: newOrder.id,
              runNumber: i + 1,
              scheduledAt,
              quantity: runQty,
              status: isNativeDrip ? "PROCESSING" : i === 0 ? "COMPLETED" : "PENDING",
              providerOrderId: isNativeDrip ? providerOrderId : i === 0 ? providerOrderId : null,
              cost: runCost,
            },
          });
        }

        return newOrder;
      });

      let updatedDripBalance: number | null = null;
      if (providerConnection && providerConnection.balance !== null && !providerConnection.isMock) {
        updatedDripBalance = Math.max(0, Number((providerConnection.balance - totalCharge).toFixed(4)));
        await prisma.userProviderConnection.update({
          where: { id: providerConnection.id },
          data: { balance: updatedDripBalance },
        }).catch(() => {});
      }

      await prisma.auditLog.create({
        data: {
          action: "DRIP_FEED_ORDER_PLACED",
          actor: "Customer",
          details: `Drip Feed order ${orderRef} placed: ${runs} runs (total ${totalQuantity} units) every ${interval}m (Provider Order #${providerOrderId})`,
          userId,
        },
      });

      const fullOrder = await prisma.order.findUnique({
        where: { id: order.id },
        include: { service: true, dripFeedRuns: { orderBy: { runNumber: "asc" } } },
      });

      return NextResponse.json({
        success: true,
        order: fullOrder,
        providerOrderId: fullOrder?.providerOrderId || providerOrderId,
        balance: updatedDripBalance,
        currency: providerConnection?.currency || "USD",
        message: `Drip feed order #${providerOrderId || orderRef} placed successfully! ${runs} runs scheduled every ${interval} minutes.`,
      });
    }

    const totalCost = Number(((requestedQuantity / 1000) * service.ratePer1000).toFixed(4));

    // -----------------------------------------------------------------------
    // Change 14: Comprehensive Pre-Order Validation Suite
    // Reject BEFORE charging anything with a clear, calm message explaining what to fix.
    // -----------------------------------------------------------------------

    // 1. Link format validation (valid URL and matching platform syntax)
    const platform = service.platform?.toLowerCase() || "";
    const lowerUrl = targetUrl.toLowerCase();
    if (platform.includes("instagram") && !lowerUrl.includes("instagram.com")) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid Instagram post or reel link (e.g. https://www.instagram.com/p/...)" },
        { status: 400 }
      );
    }
    if (platform.includes("tiktok") && !lowerUrl.includes("tiktok.com")) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid TikTok video link (e.g. https://www.tiktok.com/@user/video/...)" },
        { status: 400 }
      );
    }
    if (platform.includes("youtube") && !lowerUrl.includes("youtube.com") && !lowerUrl.includes("youtu.be")) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid YouTube video link" },
        { status: 400 }
      );
    }

    // 2. Wallet Balance Check
    // Master Admin uses their own upstream provider API and is NOT charged from wallet.
    // ALL other users (USER role + co-admins) MUST have sufficient walletBalance to place any order.
    if (!user) {
      return NextResponse.json({ success: false, error: "User account not found." }, { status: 404 });
    }
    if (!isMaster && currentBalance < totalCost) {
      const needed = Number((totalCost - currentBalance).toFixed(2));
      return NextResponse.json(
        {
          success: false,
          error: `Insufficient wallet balance. This order costs ₹${totalCost.toFixed(2)}, but your wallet has ₹${currentBalance.toFixed(2)}. Please add funds to your wallet.`,
          required: totalCost,
          currentBalance,
          needed,
        },
        { status: 402 }
      );
    }

    if (providerConnection && !providerConnection.active) {
      return NextResponse.json(
        { success: false, error: "The chosen provider is currently disconnected or paused. Please check your API Key tab." },
        { status: 400 }
      );
    }

    // Validate provider API key
    if (providerConnection && !providerConnection.isMock) {
      const { decryptApiKey } = await import("@/lib/security/crypto");
      const decryptedKey = decryptApiKey(providerConnection.apiKeyEncrypted);
      if (!decryptedKey || decryptedKey.trim() === "") {
        return NextResponse.json(
          { success: false, error: `Provider "${providerConnection.name}" API key is invalid or unconfigured. Please update your key in the Wallet tab.` },
          { status: 400 }
        );
      }
    }

    // Validate provider balance (refresh live from upstream if cached DB balance looks low)
    await refreshProviderBalanceIfLow(providerConnection, totalCost);
    if (isProviderBalanceInsufficient(providerConnection, totalCost) && providerConnection && providerConnection.balance !== null) {
      // Record High Priority Admin Alert (Lights up Red 1 in Admin Panel)
      await recordAdminAlert({
        severity: "high",
        type: "insufficient_balance",
        providerId: providerConnection.id,
        providerName: providerConnection.name,
        userId,
        reason: `Admin provider "${providerConnection.name}" has run out of balance (${providerConnection.currency} ${providerConnection.balance.toFixed(2)}). User tried to place order for service "${service.name}".`,
      }).catch(() => {});

      return NextResponse.json(
        {
          success: false,
          error: "Admin has run out of balance in the upstream provider.",
          isAdminOutOfBalance: true,
          providerName: "Fulfillment Network",
          canNotifyAdmin: true,
          supportUrl: "https://t.me/Ghostfinds",
          message: "Admin fulfillment balance is currently being refilled. Your account balance was NOT charged. Please tap Notify Admin or contact Telegram support.",
        },
        { status: 503 }
      );
    }

    // Case A: Instant Order Submission (Sent immediately to provider)
    if (scheduleMode === "INSTANT" || stepsCount === 1) {
      const targetProviderServiceId = service.providerServiceId || service.externalId;
      const providerRes = await adapter.createOrder({
        serviceExternalId: targetProviderServiceId,
        targetUrl,
        quantity: requestedQuantity,
      });

      if (!providerRes.success) {
        // Upstream rejected: DO NOT CHARGE USER! Reject before charging.
        return NextResponse.json(
          {
            success: false,
            error: providerRes.error || "Provider rejected order placement. Nothing was charged.",
          },
          { status: 422 }
        );
      }

      // Success: Transactionally debit user wallet and record order
      // Master Admin uses provider API balance — wallet not charged
      const debited = isMaster ? 0 : totalCost;
      const newBal = isMaster ? currentBalance : Number((currentBalance - debited).toFixed(2));
      const order = await prisma.$transaction(async (tx) => {
        if (!isMaster && debited > 0) {
          await tx.user.update({
            where: { id: userId },
            data: { walletBalance: newBal },
          });

          await tx.walletTransaction.create({
            data: {
              userId,
              type: "DEBIT",
              amount: -debited,
              balanceAfter: newBal,
              referenceId: orderRef,
              description: `Order ${orderRef} (${service.name}, ${requestedQuantity.toLocaleString()} units)`,
            },
          });
        }

        return tx.order.create({
          data: {
            orderRef,
            serviceId: service.id,
            providerId: legacyProviderId,
            targetUrl,
            requestedQuantity,
            submittedQuantity: requestedQuantity,
            deliveredQuantity: 0,
            remainingQuantity: requestedQuantity,
            failedQuantity: 0,
            unitCost,
            totalCost,
            isScheduled: false,
            scheduleMode: "INSTANT",
            status: "PROCESSING",
            providerOrderId: String(providerRes.providerOrderId),
            userId,
          },
          include: { service: true },
        });
      });

      let updatedInstantBalance: number | null = null;
      if (providerConnection && providerConnection.balance !== null && !providerConnection.isMock) {
        updatedInstantBalance = Math.max(0, Number((providerConnection.balance - totalCost).toFixed(4)));
        await prisma.userProviderConnection.update({
          where: { id: providerConnection.id },
          data: { balance: updatedInstantBalance },
        }).catch(() => {});
      }

      await prisma.auditLog.create({
        data: {
          action: "ORDER_SUBMITTED",
          actor: "Customer",
          details: `Order ${orderRef} successfully submitted to provider (${providerRes.providerOrderId})`,
          userId,
        },
      });

      return NextResponse.json({
        success: true,
        order,
        providerOrderId: String(providerRes.providerOrderId),
        balance: updatedInstantBalance,
        currency: providerConnection?.currency || "USD",
      });
    }

    // Case B: Scheduled Growth Planner Order
    const plan = calculateGrowthPlan({
      service,
      targetUrl,
      totalQuantity: requestedQuantity,
      scheduleMode: scheduleMode as ScheduleMode,
      timingMode,
      stepsCount,
      intervalMinutes,
      totalDurationMinutes,
      customStepQuantities,
      customIntervals,
      seed: parsed.data.seed,
      smoothness: parsed.data.smoothness,
      spikeIntensity: parsed.data.spikeIntensity,
      enforceExactAllocation: true,
      startDate: new Date(),
    });

    if (!plan.valid) {
      return NextResponse.json(
        { success: false, error: plan.errorMessage || "Invalid schedule configuration." },
        { status: 400 }
      );
    }

    // Transactionally debit wallet (for non-master users) and create Order + persistent steps
    const newBal = isMaster ? currentBalance : Number((currentBalance - totalCost).toFixed(2));
    const order = await prisma.$transaction(async (tx) => {
      if (!isMaster && totalCost > 0) {
        await tx.user.update({
          where: { id: userId },
          data: { walletBalance: newBal },
        });

        await tx.walletTransaction.create({
          data: {
            userId,
            type: "DEBIT",
            amount: -totalCost,
            balanceAfter: newBal,
            referenceId: orderRef,
            description: `Scheduled Growth Order ${orderRef} (${stepsCount} steps, ${requestedQuantity.toLocaleString()} units)`,
          },
        });
      }

      const newOrder = await tx.order.create({
        data: {
          orderRef,
          serviceId: service.id,
          providerId: legacyProviderId,
          targetUrl,
          requestedQuantity,
          submittedQuantity: 0,
          deliveredQuantity: 0,
          remainingQuantity: requestedQuantity,
          failedQuantity: 0,
          unitCost,
          totalCost,
          isScheduled: true,
          scheduleMode,
          status: "SCHEDULED",
          userId,
        },
      });

      for (const step of plan.steps) {
        await tx.scheduledDeliveryStep.create({
          data: {
            orderId: newOrder.id,
            stepNumber: step.stepNumber,
            scheduledTime: new Date(step.scheduledTime),
            quantity: step.quantity,
            status: "PENDING",
            idempotencyKey: `${orderRef}-step-${step.stepNumber}`,
          },
        });
      }

      return newOrder;
    });

    await prisma.auditLog.create({
      data: {
        action: "GROWTH_PLAN_SCHEDULED",
        actor: "Customer",
        details: `Growth plan ${orderRef} created with ${plan.steps.length} persistent steps across ${intervalMinutes}m intervals`,
        userId,
      },
    });

    const fullOrder = await prisma.order.findUnique({
      where: { id: order.id },
      include: {
        service: true,
        steps: { orderBy: { stepNumber: "asc" } },
      },
    });

    return NextResponse.json({ success: true, order: fullOrder });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to process order" },
      { status: 500 }
    );
  }
}

interface OrdersCacheEntry {
  data: any;
  timestamp: number;
}
const ORDERS_CACHE = new Map<string, OrdersCacheEntry>();
const ORDERS_CACHE_TTL_MS = 8 * 1000; // 8 seconds memory cache for sub-millisecond response

export async function GET(request: Request) {
  try {
    const session = await getAuthSession(request);
    if (!session.authenticated || !session.user) {
      return NextResponse.json(
        { success: false, error: "Authentication required to view orders." },
        { status: 401 }
      );
    }
    const userId = session.user.id;
    const isAdmin = session.role === "ADMIN";

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "ALL";
    const search = searchParams.get("search") || "";
    const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
    const limit = Math.max(1, Math.min(50, parseInt(searchParams.get("limit") || "15")));
    const skip = (page - 1) * limit;

    // Fast In-Memory Cache Check (<1ms response time)
    const cacheKey = `${userId}:${status}:${page}:${limit}:${search}`;
    const cached = ORDERS_CACHE.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < ORDERS_CACHE_TTL_MS) {
      return NextResponse.json(cached.data, {
        headers: {
          "Cache-Control": "private, max-age=5, stale-while-revalidate=30",
          "X-Cache": "HIT",
        },
      });
    }

    const where: any = {};
    if (!isAdmin) {
      where.userId = userId;
    }

    if (status === "ENGAGEMENT") {
      const engConditions = [
        { scheduleMode: "TIKTOK_ENGAGEMENT" },
        { orderRef: { startsWith: "ENG-" } },
      ];
      if (search) {
        where.AND = [
          { OR: engConditions },
          {
            OR: [
              { orderRef: { contains: search } },
              { providerOrderId: { contains: search } },
              { targetUrl: { contains: search } },
              { service: { name: { contains: search } } },
            ],
          },
        ];
      } else {
        where.OR = engConditions;
      }
    } else {
      if (status && status !== "ALL") {
        where.status = status;
      }
      if (search) {
        where.OR = [
          { orderRef: { contains: search } },
          { providerOrderId: { contains: search } },
          { targetUrl: { contains: search } },
          { service: { name: { contains: search } } },
        ];
      }
    }

    const statusCountWhere: any = {};
    if (!isAdmin) {
      statusCountWhere.userId = userId;
    }

    // Auto-sync any orphaned ScheduledOrderJob rows so they immediately appear in Orders
    try {
      const unlinkedJobs = await prisma.scheduledOrderJob.findMany({
        where: {
          status: "SCHEDULED",
          ...(isAdmin ? {} : { userId }),
          orders: { none: {} },
        },
        take: 20,
      });

      for (const job of unlinkedJobs) {
        try {
          const payload = JSON.parse(job.payload);
          if (job.jobType === "SINGLE" && payload.serviceId) {
            const service = await prisma.service.findUnique({ where: { id: payload.serviceId } });
            if (service) {
              const requestedQuantity = Number(payload.requestedQuantity) || service.minQuantity;
              const unitCost = service.ratePer1000 / 1000;
              const totalCost = Number(((requestedQuantity / 1000) * service.ratePer1000).toFixed(4));
              await prisma.order.create({
                data: {
                  orderRef: job.jobRef,
                  serviceId: service.id,
                  providerId: service.providerId || null,
                  targetUrl: String(payload.targetUrl || ""),
                  requestedQuantity,
                  submittedQuantity: 0,
                  deliveredQuantity: 0,
                  remainingQuantity: requestedQuantity,
                  failedQuantity: 0,
                  unitCost,
                  totalCost,
                  isScheduled: true,
                  scheduleMode: "SCHEDULED",
                  status: "SCHEDULED",
                  scheduledJobId: job.id,
                  userId: job.userId || userId,
                  notes: JSON.stringify({
                    scheduledFor: job.scheduledFor.toISOString(),
                    timezone: job.timezone,
                    jobRef: job.jobRef,
                    serviceName: service.name,
                    platform: service.platform,
                  }),
                },
              });
            }
          }
        } catch {}
      }
    } catch {}

    // Parallel query execution: runs data fetch, total count, and tab counts simultaneously
    const [orders, totalCount, statusCounts, engagementCount] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          service: {
            select: {
              id: true,
              externalId: true,
              name: true,
              platform: true,
              category: true,
              ratePer1000: true,
              minQuantity: true,
              maxQuantity: true,
              refillSupported: true,
              cancelSupported: true,
              dripFeedSupported: true,
              userProviderId: true,
              providerId: true,
              userProvider: { select: { id: true, name: true, apiUrl: true, currency: true } },
              provider: { select: { id: true, name: true, currency: true } },
            },
          },
          scheduledJob: {
            select: {
              id: true,
              jobRef: true,
              jobType: true,
              status: true,
              scheduledFor: true,
              timezone: true,
            },
          },
          dripFeedRuns: {
            select: {
              id: true,
              runNumber: true,
              quantity: true,
              status: true,
              providerOrderId: true,
              scheduledAt: true,
              errorMessage: true,
            },
            orderBy: { runNumber: "asc" },
          },
          steps: {
            select: {
              id: true,
              stepNumber: true,
              quantity: true,
              status: true,
              scheduledTime: true,
              providerOrderId: true,
              errorMessage: true,
            },
            orderBy: { stepNumber: "asc" },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.order.count({ where }),
      prisma.order.groupBy({
        by: ["status"],
        where: statusCountWhere,
        _count: { id: true },
      }),
      prisma.order.count({
        where: {
          ...statusCountWhere,
          OR: [
            { scheduleMode: "TIKTOK_ENGAGEMENT" },
            { orderRef: { startsWith: "ENG-" } },
          ],
        },
      }),
    ]);

    const countMap: Record<string, number> = { ALL: totalCount, ENGAGEMENT: engagementCount };
    statusCounts.forEach((c) => {
      countMap[c.status] = c._count.id;
    });

    // Attach EngagementOrder telemetry for TikTok Engagement orders (Requirement 6)
    const engOrderRefs = orders
      .filter((o) => o.scheduleMode === "TIKTOK_ENGAGEMENT" || o.orderRef.startsWith("ENG-"))
      .map((o) => o.orderRef);

    if (engOrderRefs.length > 0) {
      const engOrders = await prisma.engagementOrder.findMany({
        where: { orderRef: { in: engOrderRefs } },
        select: {
          id: true,
          orderRef: true,
          deliveredViews: true,
          plannedViews: true,
          deliveredLikes: true,
          plannedLikes: true,
          status: true,
          presetKey: true,
          updatedAt: true,
          runs: {
            select: { id: true, status: true, engagementType: true, runNumber: true },
          },
        },
      });
      const engMap = new Map(engOrders.map((e) => [e.orderRef, e]));
      for (const ord of orders as any[]) {
        if (engMap.has(ord.orderRef)) {
          ord.engagementOrder = engMap.get(ord.orderRef);
        }
      }
    }

    // Self-healing for drip-feed & scheduled orders that were previously marked COMPLETED while batches were still pending
    for (const ord of orders) {
      if (ord.dripFeedRuns && ord.dripFeedRuns.length > 0) {
        const hasPending = ord.dripFeedRuns.some((r) => ["PENDING", "PROCESSING"].includes(r.status));
        const completedRunsQty = ord.dripFeedRuns
          .filter((r) => r.status === "COMPLETED")
          .reduce((sum, r) => sum + r.quantity, 0);
        const submittedQty = ord.dripFeedRuns
          .filter((r) => r.status !== "PENDING")
          .reduce((sum, r) => sum + r.quantity, 0);

        if (hasPending && (ord.status === "COMPLETED" || ord.deliveredQuantity > completedRunsQty)) {
          const remainingQty = Math.max(0, ord.requestedQuantity - completedRunsQty);

          await prisma.order.update({
            where: { id: ord.id },
            data: {
              status: "PROCESSING",
              submittedQuantity: submittedQty,
              deliveredQuantity: completedRunsQty,
              remainingQuantity: remainingQty,
            },
          }).catch(() => {});

          ord.status = "PROCESSING";
          ord.submittedQuantity = submittedQty;
          ord.deliveredQuantity = completedRunsQty;
          ord.remainingQuantity = remainingQty;
        }
      }
    }

    // Proactive auto-sync for active SINGLE-INSTANT orders on the current page
    // (Drip-feed and scheduled orders are excluded so batch-1 status never overwrites the parent order)
    const activeOrdersWithRef = orders.filter(
      (o) =>
        !["COMPLETED", "CANCELLED", "FAILED"].includes(o.status) &&
        Boolean(o.providerOrderId) &&
        !o.isScheduled &&
        o.scheduleMode !== "DRIP_FEED" &&
        (!o.dripFeedRuns || o.dripFeedRuns.length === 0) &&
        (!o.steps || o.steps.length === 0)
    );

    if (activeOrdersWithRef.length > 0) {
      try {
        const providerGroups: Record<string, typeof activeOrdersWithRef> = {};
        for (const ord of activeOrdersWithRef) {
          const pId = ord.service?.userProvider?.id || ord.service?.provider?.id || "default";
          if (!providerGroups[pId]) providerGroups[pId] = [];
          providerGroups[pId].push(ord);
        }

        for (const [pId, groupOrders] of Object.entries(providerGroups)) {
          const targetPId = pId === "default" ? undefined : pId;
          const { adapter } = await getActiveProvider(userId, targetPId);
          const pOrderIds = groupOrders
            .map((o) => o.providerOrderId!)
            .filter(Boolean)
            .slice(0, 15);

          if (pOrderIds.length > 0) {
            const statusMap: Record<string, any> = (await Promise.race([
              adapter.getMultipleOrdersStatus(pOrderIds),
              new Promise<Record<string, any>>((_, reject) => setTimeout(() => reject(new Error("Timeout")), 2500)),
            ]).catch(() => ({}))) || {};

            for (const ord of groupOrders) {
              if (!ord.providerOrderId) continue;
              const sRes = statusMap[ord.providerOrderId];
              if (sRes && sRes.success) {
                let delivered = ord.deliveredQuantity;
                let remains = typeof sRes.remains === "number" ? sRes.remains : ord.remainingQuantity;

                if (sRes.status === "COMPLETED") {
                  delivered = ord.requestedQuantity;
                  remains = 0;
                } else if (typeof sRes.remains === "number") {
                  delivered = Math.max(0, ord.requestedQuantity - sRes.remains);
                }

                if (sRes.status !== ord.status || delivered !== ord.deliveredQuantity) {
                  await prisma.order.update({
                    where: { id: ord.id },
                    data: {
                      status: sRes.status,
                      deliveredQuantity: delivered,
                      remainingQuantity: remains,
                    },
                  }).catch(() => {});

                  if (countMap[ord.status] && countMap[ord.status] > 0) {
                    countMap[ord.status]--;
                  }
                  countMap[sRes.status] = (countMap[sRes.status] || 0) + 1;

                  ord.status = sRes.status;
                  ord.deliveredQuantity = delivered;
                  ord.remainingQuantity = remains;
                }
              }
            }
          }
        }
      } catch {
        // Safe non-blocking fallback
      }
    }

    const responsePayload = {
      success: true,
      orders,
      pagination: {
        total: totalCount,
        page,
        limit,
        totalPages: Math.ceil(totalCount / limit),
      },
      counts: countMap,
    };

    ORDERS_CACHE.set(cacheKey, { data: responsePayload, timestamp: Date.now() });

    return NextResponse.json(responsePayload, {
      headers: {
        "Cache-Control": "private, max-age=5, stale-while-revalidate=30",
        "X-Cache": "MISS",
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to load orders" },
      { status: 500 }
    );
  }
}
