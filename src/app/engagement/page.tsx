"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
import { motion, AnimatePresence, MotionConfig } from "motion/react";
import { toast } from "sonner";
import {
  Zap,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
  ArrowRight,
  Clock,
  Wallet,
  Play,
  Check,
  RefreshCw,
  Eye,
  Heart,
  Bookmark,
  Share2,
  Repeat,
  MessageSquare,
  Calendar,
  Layers,
  Send,
  Plus,
  Flame,
  Rocket,
  Crown,
  Link2,
  Users,
  X,
  Sparkles,
  Minus,
  Sun,
  Moon,
  SlidersHorizontal,
  TrendingUp,
  Activity,
} from "lucide-react";
import { AdminOutOfBalanceBanner } from "@/components/AdminOutOfBalanceBanner";
import { LiveOrganicGrowthPreview } from "@/components/engagement/LiveOrganicGrowthPreview";
import {
  generatePattern,
  DEFAULT_PACKAGES,
  buildDynamicPackageConfig,
  PackageConfig,
  DeterministicPlan,
  DeliveryControls,
  CurveStylePreset,
  DEFAULT_PROVIDER_MINIMUMS,
  DEFAULT_INSTAGRAM_PROVIDER_MINIMUMS,
  DEFAULT_TIKTOK_CONFIG,
  DEFAULT_INSTAGRAM_CONFIG,
} from "@/lib/engagement/deterministic-pattern-engine";
import { EngagementPageSkeleton } from "@/components/ui/PageLoadingSkeletons";
import { MetricScheduleCard } from "@/components/engagement/MetricScheduleCard";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

function TikTokIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.89 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.32 0 .62.06.9.16V9.45a6.37 6.37 0 0 0-.9-.06A6.34 6.34 0 0 0 3 15.73 6.34 6.34 0 0 0 9.34 22a6.34 6.34 0 0 0 6.34-6.27V9.17a8.16 8.16 0 0 0 4.91 1.63v-3.47c-.34 0-.68-.05-1-.14z" />
    </svg>
  );
}

function InstagramIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

interface ApiStatusItem {
  connected: boolean;
  valid: boolean;
  name: string;
  connectionId: string | null;
  balance: number | null;
  currency: string;
  hasService: boolean;
  service: {
    id: string;
    providerServiceId: string;
    name: string;
    minQuantity: number;
    maxQuantity: number;
    ratePer1000: number;
  } | null;
  message: string;
}

interface EngagementStatusResponse {
  success: boolean;
  enabled: boolean;
  isAdmin?: boolean;
  isVip?: boolean;
  accountType?: string;
  walletBalance: number;
  readyToOrder: boolean;
  zeofame: ApiStatusItem;
  xmedia: ApiStatusItem;
  pricingRates?: {
    tiktok: {
      views: number;
      likes: number;
      saves: number;
      shares: number;
      reposts: number;
      comments: number;
    };
    instagram: {
      views: number;
      likes: number;
      saves: number;
      shares: number;
      reposts: number;
      comments: number;
    };
  };
  presets?: any[];
  config: any;
  pricing: any;
}

interface PostPreviewData {
  authorHandle: string;
  authorName: string;
  title: string;
  thumbnailUrl: string;
  videoId?: string;
  views?: number;
}

interface PresetVisualMeta {
  tierBadge: string;
  shortTitle: string;
  durationShort: string;
  icon: any;
  isPopular?: boolean;
}

function getPresetVisuals(pkg: PackageConfig): PresetVisualMeta {
  const id = (pkg.id || "").toLowerCase();
  const name = (pkg.name || "").toLowerCase();

  if (id.includes("50k") || name.includes("50k")) {
    return { tierBadge: "50K", shortTitle: "Mega Viral", durationShort: "5 Days", icon: Crown };
  }
  if (id.includes("15k") || name.includes("15k")) {
    return { tierBadge: "15K", shortTitle: "Acceleration", durationShort: "3 Days", icon: Sparkles };
  }
  if (id.includes("7k_drip") || id.includes("10k_drip")) {
    return { tierBadge: "7K", shortTitle: "View Engagement", durationShort: "~10h", icon: Zap, isPopular: true };
  }
  if (id.includes("10k") || name.includes("10k")) {
    return { tierBadge: "10K", shortTitle: "Breakthrough", durationShort: "2 Days", icon: Flame, isPopular: true };
  }
  if (id.includes("5k") || name.includes("5k")) {
    return { tierBadge: "5K", shortTitle: "Velocity", durationShort: "24h", icon: Rocket };
  }
  return { tierBadge: "2K", shortTitle: "Starter", durationShort: "6h", icon: Zap };
}

function formatBdTime(date: Date): string {
  return (
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Dhaka",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date) + " BD"
  );
}

function snapTo15MinuteGrid(d: Date): Date {
  const ms = 1000 * 60 * 15;
  return new Date(Math.round(d.getTime() / ms) * ms);
}

export default function EngagementPage() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusData, setStatusData] = useState<EngagementStatusResponse | null>(null);

  // Selected platform & package (Custom Views is primary by default)
  const [platform, setPlatform] = useState<"TikTok" | "Instagram">("TikTok");
  const [selectedPackageId, setSelectedPackageId] = useState<string>("tiktok_2k");
  const [useCustomViews, setUseCustomViews] = useState<boolean>(true);
  const [customViewsInput, setCustomViewsInput] = useState<number>(3500);
  const [customViewsText, setCustomViewsText] = useState<string>("3500");

  // Add-ons state (2K Starter defaults to Views + Likes only; 5K+ enables Saves & Comments)
  const [addOnLikes, setAddOnLikes] = useState<boolean>(true);
  const [addOnSaves, setAddOnSaves] = useState<boolean>(false);
  const [addOnShares, setAddOnShares] = useState<boolean>(false);
  const [addOnReposts, setAddOnReposts] = useState<boolean>(false);
  const [addOnComments, setAddOnComments] = useState<boolean>(false);
  const [commentsCount, setCommentsCount] = useState<number>(5);
  const [customCommentsText, setCustomCommentsText] = useState<string>("");

  // URL & Post preview
  const [targetUrl, setTargetUrl] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<PostPreviewData | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);

  // Follower count & timing
  const [followers, setFollowers] = useState<number>(500);
  const [startMode, setStartMode] = useState<"now" | "schedule">("now");
  const [scheduledDate, setScheduledDate] = useState<string>(() => {
    const d = new Date();
    return d.toISOString().split("T")[0];
  });
  const [scheduledTime, setScheduledTime] = useState<string>("12:00");

  // Techy Delivery Curve & Peak Hours Controls
  const [dayNightMode, setDayNightMode] = useState<"circadian" | "night_owl" | "flat_24_7">("circadian");
  const [peakWindow, setPeakWindow] = useState<"auto" | "morning" | "afternoon" | "evening">("auto");
  const [curveStyle, setCurveStyle] = useState<CurveStylePreset>("organic");
  const [nightThrottlePct, setNightThrottlePct] = useState<number>(45);
  const [deliveryDurationHours, setDeliveryDurationHours] = useState<number | undefined>(undefined);
  const [activeCampaignPreset, setActiveCampaignPreset] = useState<string | null>(null);
  const [showPacingStudio, setShowPacingStudio] = useState<boolean>(true);

  const deliveryControls: DeliveryControls = useMemo(
    () => ({ dayNightMode, peakWindow, curveStyle, nightThrottlePct, deliveryDurationHours }),
    [dayNightMode, peakWindow, curveStyle, nightThrottlePct, deliveryDurationHours]
  );

  // Pattern seed
  const [patternSeed, setPatternSeed] = useState<string>(
    () => `aurasmm_${Math.random().toString(36).substring(2, 9)}`
  );

  // Terms agreement & submission
  const [agreedToTerms, setAgreedToTerms] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [adminOutOfBalance, setAdminOutOfBalance] = useState<{
    isOutOfBalance: boolean;
    providerName: string;
  } | null>(null);
  const [successReceipt, setSuccessReceipt] = useState<any | null>(null);

  // Active platform rates from status API
  const currentRates = useMemo(() => {
    const ratesObj =
      platform === "Instagram" ? statusData?.pricingRates?.instagram : statusData?.pricingRates?.tiktok;
    if (ratesObj) return ratesObj;
    if (platform === "Instagram") {
      return { views: 1.0, likes: 35.57, saves: 6.7, shares: 2.0, reposts: 152.45, comments: 2113.92 };
    }
    return { views: 4.5, likes: 2.0, saves: 0.8, shares: 0.8, reposts: 0.8, comments: 15.0 };
  }, [platform, statusData?.pricingRates]);

  // Exact dynamic price calculation: (qty/1000) * rate
  const getPackagePrice = useCallback(
    (
      pkg: PackageConfig,
      rates: { views: number; likes: number; saves: number; shares: number; reposts: number; comments: number }
    ) => {
      const v = ((pkg.views_total || pkg.base_views || 2000) / 1000) * rates.views;
      const l = ((pkg.likes || 0) / 1000) * rates.likes;
      const s = ((pkg.saves || 0) / 1000) * rates.saves;
      const sh = ((pkg.shares || 0) / 1000) * rates.shares;
      const rep = ((pkg.reposts || 0) / 1000) * rates.reposts;
      const c = ((pkg.comments || 0) / 1000) * rates.comments;
      return Number((v + l + s + sh + rep + c).toFixed(2));
    },
    []
  );

  // Memoized packages list combining defaults with live database preset prices & metrics
  const packagesList: PackageConfig[] = useMemo(() => {
    const rawList: (PackageConfig | null)[] = Object.values(DEFAULT_PACKAGES).map((defaultPkg) => {
      if (Array.isArray(statusData?.presets)) {
        const match = statusData.presets.find((p: any) => p.id === defaultPkg.id);
        if (match) {
          const isEnabled = match.disabled !== true && match.enabled !== false;
          const targetViews = match.views_total || match.targetViews || defaultPkg.views_total;
          const targetLikes = match.targetLikes ?? defaultPkg.likes;
          const targetSaves = match.targetSaves ?? defaultPkg.saves;
          const targetShares = match.targetShares ?? defaultPkg.shares;
          const dynamicPrice = getPackagePrice(
            {
              ...defaultPkg,
              views_total: targetViews,
              likes: targetLikes,
              saves: targetSaves,
              shares: targetShares,
            },
            currentRates
          );
          return {
            ...defaultPkg,
            enabled: isEnabled,
            disabled: !isEnabled,
            price_inr: dynamicPrice,
            views_total: targetViews,
            base_duration_hours: match.base_duration_hours || match.durationHours || defaultPkg.base_duration_hours,
            likes: targetLikes,
            saves: targetSaves,
            shares: targetShares,
            min_followers_note: match.min_followers_note || defaultPkg.min_followers_note,
          };
        }
        if (!statusData?.isAdmin) {
          return null;
        }
      }
      return {
        ...defaultPkg,
        price_inr: getPackagePrice(defaultPkg, currentRates),
      };
    });

    const list: PackageConfig[] = rawList
      .filter((p): p is PackageConfig => p !== null)
      .filter((p) => !(platform === "Instagram" && p.id === "tiktok_7k_drip"));

    if (!statusData?.isAdmin) {
      return list.filter((p) => p.disabled !== true && p.enabled !== false);
    }
    return list;
  }, [statusData?.presets, statusData?.isAdmin, currentRates, getPackagePrice, platform]);

  // Active package definition (supports both preset tiers and custom view counts)
  const currentPackage: PackageConfig = useMemo(() => {
    if (useCustomViews) {
      const dyn = buildDynamicPackageConfig(customViewsInput, platform);
      return {
        ...dyn,
        price_inr: getPackagePrice(dyn, currentRates),
      };
    }
    const found = packagesList.find(
      (p) => p.id === selectedPackageId && (statusData?.isAdmin || (p.disabled !== true && p.enabled !== false))
    );
    return found || packagesList[0] || DEFAULT_PACKAGES.tiktok_2k;
  }, [useCustomViews, customViewsInput, platform, currentRates, getPackagePrice, packagesList, selectedPackageId, statusData?.isAdmin]);

  const handleSelectPackage = useCallback(
    (pkgId: string) => {
      setUseCustomViews(false);
      setSelectedPackageId(pkgId);
      const targetPkg = packagesList.find((p) => p.id === pkgId) || DEFAULT_PACKAGES[pkgId] || DEFAULT_PACKAGES.tiktok_2k;
      const pkgViews = targetPkg.views_total || targetPkg.base_views || 2000;
      const isUpperTier = pkgViews >= 5000;
      setAddOnLikes((targetPkg.likes ?? 0) > 0 || true);
      setAddOnSaves(isUpperTier ? ((targetPkg.saves ?? 0) > 0 || true) : false);
      setAddOnShares(false);
      setAddOnReposts(false);
      setAddOnComments(isUpperTier);
      if (isUpperTier) {
        const defaultComments = pkgViews >= 50000 ? 23 : pkgViews >= 15000 ? 11 : pkgViews >= 10000 ? 7 : (platform === "Instagram" ? 4 : 5);
        setCommentsCount(defaultComments);
      }
    },
    [packagesList, platform]
  );

  const handleCustomViewsChange = useCallback(
    (rawVal: number, syncText = true) => {
      const clamped = Math.max(500, Math.min(1_000_000, Math.round(rawVal || 500)));
      setUseCustomViews(true);
      setCustomViewsInput(clamped);
      if (syncText) setCustomViewsText(String(clamped));
      const isUpperTier = clamped >= 5000;
      setAddOnLikes(true);
      setAddOnSaves(clamped >= 2000);
      if (!isUpperTier) {
        setAddOnShares(false);
        setAddOnReposts(false);
        setAddOnComments(false);
      } else {
        setAddOnComments(true);
        const dyn = buildDynamicPackageConfig(clamped, platform);
        setCommentsCount(Math.max(platform === "Instagram" ? 1 : 5, dyn.comments || 5));
      }
    },
    [platform]
  );

  const handleCustomViewsTextChange = useCallback(
    (raw: string) => {
      const digits = raw.replace(/[^0-9]/g, "");
      setUseCustomViews(true);
      setCustomViewsText(digits);
      if (digits.length > 0) {
        const num = Number(digits);
        if (Number.isFinite(num) && num >= 500) {
          handleCustomViewsChange(num, false);
        }
      }
    },
    [handleCustomViewsChange]
  );

  // Calculated start time
  const computedStartTime = useMemo(() => {
    if (startMode === "now") {
      return snapTo15MinuteGrid(new Date());
    }
    try {
      const [hours, minutes] = scheduledTime.split(":").map(Number);
      const combined = new Date(scheduledDate);
      combined.setHours(hours || 0, minutes || 0, 0, 0);
      return snapTo15MinuteGrid(combined);
    } catch {
      return snapTo15MinuteGrid(new Date());
    }
  }, [startMode, scheduledDate, scheduledTime]);

  // Effective package incorporating signal add-ons (never force round 10/20 fallbacks)
  const effectivePackage: PackageConfig = useMemo(() => {
    const pkgViews = currentPackage.views_total || currentPackage.base_views || 2000;
    const isUpperTier = pkgViews >= 5000;
    const defaultSaves = pkgViews >= 50000 ? 173 : pkgViews >= 15000 ? 87 : pkgViews >= 10000 ? 63 : pkgViews >= 5000 ? 37 : 23;
    const defaultShares = pkgViews >= 50000 ? 113 : pkgViews >= 15000 ? 53 : pkgViews >= 10000 ? 37 : 23;
    const defaultReposts = pkgViews >= 15000 ? 23 : 13;
    return {
      ...currentPackage,
      likes: addOnLikes ? currentPackage.likes : 0,
      saves: addOnSaves ? ((currentPackage.saves ?? 0) > 0 ? (currentPackage.saves ?? 0) : defaultSaves) : 0,
      shares: isUpperTier && addOnShares ? ((currentPackage.shares ?? 0) > 0 ? (currentPackage.shares ?? 0) : defaultShares) : 0,
      reposts: isUpperTier && addOnReposts ? ((currentPackage.reposts ?? 0) > 0 ? (currentPackage.reposts ?? 0) : defaultReposts) : 0,
      comments: addOnComments ? Math.max(platform === "Instagram" ? 1 : 5, commentsCount) : 0,
    };
  }, [currentPackage, addOnLikes, addOnSaves, addOnShares, addOnReposts, addOnComments, commentsCount, platform]);

  // Platform status & config selection
  const isTikTokEnabled = statusData?.config?.tiktokEnabled !== false && statusData?.config?.enabled !== false;
  const isInstagramEnabled = statusData?.config?.instagramEnabled !== false && statusData?.config?.enabled !== false;
  const isCurrentPlatformEnabled = platform === "TikTok" ? isTikTokEnabled : isInstagramEnabled;

  const currentPlatformConfig = useMemo(() => {
    return platform === "Instagram" ? DEFAULT_INSTAGRAM_CONFIG : DEFAULT_TIKTOK_CONFIG;
  }, [platform]);

  const currentProviderMinimums = useMemo(() => {
    return platform === "Instagram" ? DEFAULT_INSTAGRAM_PROVIDER_MINIMUMS : DEFAULT_PROVIDER_MINIMUMS;
  }, [platform]);

  const customCommentsLines = useMemo(() => {
    return customCommentsText
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
  }, [customCommentsText]);

  const targetCommentsCount = effectivePackage.comments ?? 0;

  const handleCommentsChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const lines = val.split("\n");
    if (targetCommentsCount > 0 && lines.length > targetCommentsCount) {
      setCustomCommentsText(lines.slice(0, targetCommentsCount).join("\n"));
      return;
    }
    setCustomCommentsText(val);
  };

  const handleCommentsKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter") {
      const currentLines = customCommentsText.split("\n");
      if (targetCommentsCount > 0 && currentLines.length >= targetCommentsCount) {
        e.preventDefault();
      }
    }
  };

  // Generate deterministic schedule plan
  const plan: DeterministicPlan = useMemo(() => {
    return generatePattern(effectivePackage, followers, patternSeed, {
      platformConfig: currentPlatformConfig,
      providerMinimums: currentProviderMinimums,
      startDate: computedStartTime,
      userCommentLines: customCommentsLines,
      commentsMode: "USER_ONLY",
      deliveryControls,
    });
  }, [
    effectivePackage,
    followers,
    patternSeed,
    currentPlatformConfig,
    currentProviderMinimums,
    computedStartTime,
    customCommentsLines,
    deliveryControls,
  ]);

  // Exact price breakdown
  const targetViews =
    plan && plan.viewsTotal > 0 ? plan.viewsTotal : effectivePackage.views_total || effectivePackage.base_views || 2000;
  const targetLikes = effectivePackage.likes ?? 0;
  const targetSaves = effectivePackage.saves ?? 0;
  const targetShares = effectivePackage.shares ?? 0;
  const targetReposts = effectivePackage.reposts ?? 0;
  const targetComments = effectivePackage.comments ?? 0;

  const viewsCost = (targetViews / 1000) * currentRates.views;
  const likesCost = (targetLikes / 1000) * currentRates.likes;
  const savesCost = (targetSaves / 1000) * currentRates.saves;
  const sharesCost = (targetShares / 1000) * currentRates.shares;
  const repostsCost = (targetReposts / 1000) * currentRates.reposts;
  const commentsCost = (targetComments / 1000) * currentRates.comments;

  const totalCampaignPriceInr = Number(
    (viewsCost + likesCost + savesCost + sharesCost + repostsCost + commentsCost).toFixed(2)
  );

  const basePackageViewsQty =
    plan && plan.viewsTotal > 0 ? plan.viewsTotal : currentPackage.views_total || currentPackage.base_views || 2000;
  const basePackageViewsCost = (basePackageViewsQty / 1000) * currentRates.views;
  const basePackageLikesCost = ((currentPackage.likes ?? 0) / 1000) * currentRates.likes;
  const basePackageSavesCost = ((currentPackage.saves ?? 0) / 1000) * currentRates.saves;
  const basePackageSharesCost = ((currentPackage.shares ?? 0) / 1000) * currentRates.shares;
  const basePackageRepostsCost = ((currentPackage.reposts ?? 0) / 1000) * currentRates.reposts;
  const basePackageCommentsCost = ((currentPackage.comments ?? 0) / 1000) * currentRates.comments;
  const basePackagePrice = Number(
    (
      basePackageViewsCost +
      basePackageLikesCost +
      basePackageSavesCost +
      basePackageSharesCost +
      basePackageRepostsCost +
      basePackageCommentsCost
    ).toFixed(2)
  );
  const addOnsTotalPrice = Math.max(0, Number((totalCampaignPriceInr - basePackagePrice).toFixed(2)));

  const walletBalance = statusData?.walletBalance ?? 0;
  const hasSufficientFunds = walletBalance >= totalCampaignPriceInr;
  const shortfallInr = Math.max(0, Number((totalCampaignPriceInr - walletBalance).toFixed(2)));
  const isReady = Boolean(statusData?.readyToOrder);
  const isAdmin = Boolean(statusData?.isAdmin);

  const metricRuns = useMemo(() => {
    const rows = plan?.rows || [];
    const build = (
      field: "views" | "likes" | "saves" | "shares" | "reposts" | "comments",
      cumField:
        | "cumulativeViews"
        | "cumulativeLikes"
        | "cumulativeSaves"
        | "cumulativeShares"
        | "cumulativeReposts"
        | "cumulativeComments"
    ) =>
      rows
        .filter((r) => (r[field] || 0) > 0)
        .map((r) => ({
          minuteOffset: r.minuteOffset,
          qty: r[field] || 0,
          cum: r[cumField] || 0,
        }));
    return {
      views: build("views", "cumulativeViews"),
      likes: build("likes", "cumulativeLikes"),
      saves: build("saves", "cumulativeSaves"),
      shares: build("shares", "cumulativeShares"),
      reposts: build("reposts", "cumulativeReposts"),
      comments: build("comments", "cumulativeComments"),
    };
  }, [plan]);

  // Auto-fetch TikTok post preview
  useEffect(() => {
    const trimmed = targetUrl.trim();
    if (!trimmed || !trimmed.toLowerCase().includes("tiktok.com")) {
      setPreviewData(null);
      return;
    }

    if (previewAbortRef.current) {
      previewAbortRef.current.abort();
    }
    const abortController = new AbortController();
    previewAbortRef.current = abortController;

    const timer = setTimeout(async () => {
      setPreviewLoading(true);
      try {
        const res = await fetch(`/api/engagement/preview-post?url=${encodeURIComponent(trimmed)}`, {
          signal: abortController.signal,
        });
        const data = await res.json();
        if (data.success && data.data) {
          setPreviewData(data.data);
        } else {
          setPreviewData(null);
        }
      } catch (err: any) {
        if (err.name !== "AbortError") {
          setPreviewData(null);
        }
      } finally {
        setPreviewLoading(false);
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      abortController.abort();
    };
  }, [targetUrl]);

  const handleNewPattern = useCallback(() => {
    setPatternSeed(`aurasmm_${Math.random().toString(36).substring(2, 9)}`);
    toast.success("Refreshed delivery pacing curve");
  }, []);

  async function fetchStatus(isManual = false) {
    if (isManual) setRefreshing(true);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000);
    try {
      const res = await fetch("/api/engagement/status", { signal: controller.signal });
      clearTimeout(timeoutId);
      const data = await res.json();
      if (data.success) {
        setStatusData(data);
        if (isManual) toast.success("Balance & rates refreshed");
      } else {
        setErrorMsg(data.error || "Failed to load engagement status");
      }
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (err.name === "AbortError") {
        setErrorMsg("Connection timed out while reaching engagement engines. Please retry.");
      } else {
        setErrorMsg(err.message || "Failed to connect to engagement backend");
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    fetchStatus();
  }, []);

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!isCurrentPlatformEnabled) {
      setErrorMsg(`${platform} engagement ordering is currently paused by administrator.`);
      return;
    }

    const url = targetUrl.trim();
    if (!url) {
      setErrorMsg(`Please enter your ${platform} video or post link.`);
      return;
    }

    if (platform === "TikTok" && !url.toLowerCase().includes("tiktok.com")) {
      setErrorMsg("Please enter a valid TikTok video URL (e.g. https://www.tiktok.com/@username/video/...)");
      return;
    }

    if (platform === "Instagram" && !url.toLowerCase().includes("instagram.com")) {
      setErrorMsg("Please enter a valid Instagram post or reel link (e.g. https://www.instagram.com/p/... or /reel/...)");
      return;
    }

    if (targetCommentsCount > 0 && customCommentsLines.length < targetCommentsCount) {
      setErrorMsg(
        `Please enter all ${targetCommentsCount} custom comments (${customCommentsLines.length}/${targetCommentsCount} entered).`
      );
      return;
    }

    if (!agreedToTerms) {
      setErrorMsg("Please confirm that you agree to gradual, view-paced delivery.");
      return;
    }

    if (!isReady) {
      setErrorMsg("Fulfillment engines are temporarily synchronizing. Please wait a moment or contact support.");
      return;
    }

    if (!hasSufficientFunds) {
      setErrorMsg(`Insufficient wallet balance: ₹${shortfallInr.toFixed(2)} more needed.`);
      return;
    }

    setSubmitting(true);
    setAdminOutOfBalance(null);

    try {
      const res = await fetch("/api/engagement/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUrl: url,
          presetId: currentPackage.id,
          presetName: currentPackage.name,
          platform: platform,
          followers: followers,
          seed: plan.seed,
          scheduledStartTime: computedStartTime.toISOString(),
          packagePriceInr: getPackagePrice(currentPackage, currentRates),
          totalCostInr: totalCampaignPriceInr,
          customComments: customCommentsLines,
          batches: plan.batches,
          rows: plan.rows,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (data.isAdminOutOfBalance) {
          setAdminOutOfBalance({
            isOutOfBalance: true,
            providerName: data.providerName || "Fulfillment Engine",
          });
          setErrorMsg(null);
          return;
        }
        throw new Error(data.error || "Failed to create engagement order");
      }

      setSuccessReceipt(data);
      setTargetUrl("");
      setPreviewData(null);
      toast.success(`${platform} campaign launched!`);
      fetchStatus();
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (err: any) {
      const raw = err.message || "";
      let friendly = raw || "Failed to submit engagement order";
      if (raw.includes("Failed to fetch") || raw.includes("NetworkError")) {
        friendly = "Unable to connect to server. Please check your internet connection and retry.";
      } else if (raw.toLowerCase().includes("resolve") || raw.toLowerCase().includes("tiktok") || raw.toLowerCase().includes("url")) {
        friendly = "Could not resolve TikTok video. Please verify the post is public and the link is active.";
      }
      setErrorMsg(friendly);
      toast.error(friendly);
    } finally {
      setSubmitting(false);
    }
  }

  const finishTime = useMemo(() => {
    return new Date(computedStartTime.getTime() + plan.totalDurationMinutes * 60 * 1000);
  }, [computedStartTime, plan.totalDurationMinutes]);

  const activePresetMeta = getPresetVisuals(currentPackage);
  const needsCommentsInput = targetCommentsCount > 0 && customCommentsLines.length < targetCommentsCount;

  const canLaunch =
    !submitting && isReady && isCurrentPlatformEnabled && hasSufficientFunds && !needsCommentsInput && agreedToTerms;

  function renderCtaButton(compact = false) {
    const sizeCls = compact ? "px-4 py-2.5 rounded-xl text-xs" : "w-full py-3.5 rounded-2xl text-sm";

    if (!isReady) {
      return (
        <button
          type="button"
          disabled
          className={`${sizeCls} font-bold bg-[#F3F1EA] text-[#5B625F] flex items-center justify-center gap-2 cursor-not-allowed`}
        >
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{compact ? "Syncing" : "Syncing Engines..."}</span>
        </button>
      );
    }

    if (!hasSufficientFunds) {
      return (
        <Link
          href={`/wallet/pay?amount=${Math.max(50, Math.ceil(totalCampaignPriceInr - walletBalance))}`}
          className={`${sizeCls} font-extrabold bg-[#D4F04F] hover:bg-[#C5E23A] text-[#111413] flex items-center justify-center gap-2 transition-colors active:scale-[0.98]`}
        >
          <Zap className="w-3.5 h-3.5 fill-[#111413]" />
          <span>{compact ? `Add ₹${shortfallInr.toFixed(2)}` : `Add Funds (Need ₹${shortfallInr.toFixed(2)})`}</span>
        </Link>
      );
    }

    return (
      <button
        type="submit"
        disabled={!canLaunch}
        className={`${sizeCls} font-extrabold flex items-center justify-center gap-2 transition-colors ${canLaunch
            ? "bg-[#D4F04F] hover:bg-[#C5E23A] text-[#111413] cursor-pointer active:scale-[0.98]"
            : "bg-[#E4E0D3] text-[#5B625F] cursor-not-allowed"
          }`}
      >
        {submitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{compact ? "Launching..." : "Launching Campaign..."}</span>
          </>
        ) : !isCurrentPlatformEnabled ? (
          <span>{platform} Paused</span>
        ) : needsCommentsInput ? (
          <span>
            {compact ? `Comments (${customCommentsLines.length}/${targetCommentsCount})` : `Add Comments (${customCommentsLines.length}/${targetCommentsCount})`}
          </span>
        ) : (
          <>
            <Play className="w-3.5 h-3.5 fill-[#111413]" />
            <span>{compact ? "Launch Order" : `Launch Campaign • ₹${totalCampaignPriceInr.toFixed(2)}`}</span>
          </>
        )}
      </button>
    );
  }

  if (loading) {
    return <EngagementPageSkeleton />;
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative max-w-6xl mx-auto space-y-6 pb-28 lg:pb-16 font-sans">
        {/* Subtle ambient glow for glassmorphism depth */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
          <div className="absolute -top-24 right-1/4 w-96 h-96 rounded-full bg-[#D4F04F]/15 blur-3xl" />
          <div className="absolute top-1/3 -left-24 w-80 h-80 rounded-full bg-[#5E8C1F]/10 blur-3xl" />
        </div>
        {/* TOP SUB-HEADER: Sub-navigation + Wallet Pill */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E0D3] pb-4">
          <div className="inline-flex items-center p-1 rounded-2xl bg-white border border-[#E4E0D3] shadow-2xs">
            <Link
              href="/engagement"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#111413] text-[#D4F04F] transition-colors"
            >
              <Zap className="w-3.5 h-3.5 fill-[#D4F04F]" />
              <span>New Campaign</span>
            </Link>
            <Link
              href="/engagement/orders"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-[#5B625F] hover:text-[#111413] transition-colors"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Active Orders</span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchStatus(true)}
              disabled={refreshing}
              className="px-3 py-1.5 rounded-xl border border-[#E4E0D3] bg-white hover:bg-[#FAF9F5] text-xs font-semibold text-[#111413] flex items-center gap-2 transition-colors cursor-pointer"
              title="Refresh wallet balance"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#5E8C1F] ${refreshing ? "animate-spin" : ""}`} />
              <span className="tabular-nums font-bold">₹{walletBalance.toFixed(2)}</span>
            </button>

            <Link
              href="/wallet/pay"
              className="px-3.5 py-1.5 rounded-xl bg-[#D4F04F] hover:bg-[#C5E23A] text-[#111413] text-xs font-bold flex items-center gap-1 transition-colors active:scale-[0.98]"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Add Funds</span>
            </Link>
          </div>
        </div>

        {/* HERO BANNER: Organic Full Engagement */}
        <div className="relative overflow-hidden rounded-3xl bg-[#111413] text-white p-5 sm:p-6 border border-[#222826] shadow-sm">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 w-64 h-64 rounded-full bg-[#D4F04F]/15 blur-3xl"
          />
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#D4F04F] text-[#111413] flex items-center justify-center shrink-0 shadow-xs">
                <Rocket className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                    Organic Full Engagement
                  </h1>
                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-[#D4F04F] text-[10px] font-bold uppercase tracking-wider">
                    15m Pacing Engine
                  </span>
                </div>
                <p className="text-xs text-white/65 mt-0.5">
                  One link — every signal scheduled automatically on a natural, view-paced growth curve.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/10 text-[11px] font-semibold text-white/90 flex items-center gap-2 tabular-nums">
                <span className="w-2 h-2 rounded-full bg-[#D4F04F] animate-pulse" />
                <span>
                  {[
                    true,
                    addOnLikes,
                    addOnSaves,
                    (currentPackage.base_views ?? 2000) >= 5000 && addOnShares,
                    (currentPackage.base_views ?? 2000) >= 5000 && platform === "TikTok" && addOnReposts,
                    addOnComments,
                  ].filter(Boolean).length}{" "}
                  active
                </span>
                <span className="text-white/30">•</span>
                <span>{plan.rows.length} runs</span>
                <span className="text-white/30">•</span>
                <span className="text-[#D4F04F] font-bold">{plan.durationLabel}</span>
              </div>
            </div>
          </div>
        </div>

        {/* ALERTS & RECEIPT */}
        <AnimatePresence>
          {successReceipt && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: EASE_OUT }}
              className="p-4 sm:p-5 rounded-3xl bg-white border-2 border-[#5E8C1F]/40 shadow-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#D4F04F] text-[#111413] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#111413]">
                    Campaign Queued Successfully
                  </h3>
                  <p className="text-xs text-[#5B625F] mt-0.5">
                    {successReceipt.message ||
                      `Your ${platform} campaign batches are scheduled on the 15-minute pacing grid.`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href="/engagement/orders"
                  className="px-4 py-2 rounded-xl bg-[#111413] text-[#D4F04F] text-xs font-bold flex items-center gap-1.5 hover:opacity-90 transition-opacity"
                >
                  <span>Track Progress</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => setSuccessReceipt(null)}
                  className="p-2 rounded-xl bg-[#FAF9F5] border border-[#E4E0D3] text-[#5B625F] hover:text-[#111413] cursor-pointer"
                  aria-label="Dismiss receipt"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {adminOutOfBalance?.isOutOfBalance && (
          <AdminOutOfBalanceBanner
            providerName={adminOutOfBalance.providerName}
            orderType="Organic Engagement Campaign"
            serviceName={`${platform} ${activePresetMeta.tierBadge}`}
            onDismiss={() => setAdminOutOfBalance(null)}
          />
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-[#FFF5F2] border border-[#C4552D]/30 text-[#C4552D] text-xs font-semibold flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-[#C4552D]/70 hover:text-[#C4552D] cursor-pointer"
              aria-label="Close error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* MAIN 2-COLUMN BUILDER */}
        <form onSubmit={handleCreateOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: 3 FOCUSED BUILDER CARDS */}
          <div className="lg:col-span-8 space-y-5">
            {/* STEP 1: PLATFORM & VOLUME */}
            <section className="bg-white/80 backdrop-blur-xl rounded-3xl border border-white/70 ring-1 ring-[#111413]/[0.06] p-5 sm:p-6 shadow-[0_16px_40px_-16px_rgba(17,20,19,0.10),inset_0_1px_0_rgba(255,255,255,0.9)] space-y-5">
              <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-[#E4E0D3]">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-xl bg-[#111413] text-[#D4F04F] text-xs font-black flex items-center justify-center">
                    1
                  </span>
                  <h2 className="text-base font-bold text-[#111413]">Campaign Setup</h2>
                </div>
              </div>

              {/* Platform Segmented Selector */}
              <div className="grid grid-cols-2 gap-2.5">
                {(["TikTok", "Instagram"] as const).map((p) => {
                  const isActive = platform === p;
                  const enabled = p === "TikTok" ? isTikTokEnabled : isInstagramEnabled;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setPlatform(p);
                        if (p === "TikTok" && commentsCount < 5) {
                          setCommentsCount(5);
                        }
                        if (p === "Instagram" && selectedPackageId === "tiktok_7k_drip") {
                          setSelectedPackageId("tiktok_2k");
                        }
                        setErrorMsg(null);
                      }}
                      className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer flex items-center justify-between active:scale-[0.99] ${isActive
                        ? "bg-[#111413] border-[#111413] text-white"
                        : "bg-[#FAF9F5] border-[#E4E0D3] hover:border-[#111413]/30 text-[#111413]"
                        }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isActive
                            ? "bg-[#D4F04F] text-[#111413]"
                            : "bg-white border border-[#E4E0D3] text-[#111413]"
                            }`}
                        >
                          {p === "TikTok" ? (
                            <TikTokIcon className="w-4 h-4" />
                          ) : (
                            <InstagramIcon className="w-4 h-4" />
                          )}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold">{p}</span>
                            {!enabled && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#C4552D] text-white">
                                Paused
                              </span>
                            )}
                          </div>
                          <span className={`text-[11px] block ${isActive ? "text-white/65" : "text-[#5B625F]"}`}>
                            {p === "TikTok" ? "Videos & Sounds" : "Reels & Posts"}
                          </span>
                        </div>
                      </div>

                      <div
                        className={`w-4 h-4 rounded-full flex items-center justify-center ${isActive ? "bg-[#D4F04F]" : "border border-[#D8D4C7] bg-white"
                          }`}
                      >
                        {isActive && <Check className="w-2.5 h-2.5 text-[#111413] stroke-[3]" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Clipping Campaign Presets + Other Platforms */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#5B625F]">
                    Clipping Campaign Presets
                  </span>
                  {activeCampaignPreset && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCampaignPreset(null);
                        setCurveStyle("organic");
                      }}
                      className="text-[10px] font-bold text-[#5E8C1F] hover:underline cursor-pointer"
                    >
                      Clear ({activeCampaignPreset})
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { name: "Whop", curve: "whop" as CurveStylePreset },
                    { name: "Clipstake", curve: "clipstake" as CurveStylePreset },
                    { name: "Clipster", curve: "clipster" as CurveStylePreset },
                    { name: "Content Rewards", curve: "content_rewards" as CurveStylePreset },
                    { name: "Crosswave", curve: "crosswave" as CurveStylePreset },
                    { name: "Overlap AI", curve: "overlap" as CurveStylePreset },
                    { name: "Genni", curve: "genni" as CurveStylePreset },
                    { name: "Clipping.net", curve: "clipping_step" as CurveStylePreset },
                  ].map((cp) => {
                    const active = activeCampaignPreset === cp.name;
                    return (
                      <button
                        key={cp.name}
                        type="button"
                        onClick={() => {
                          setActiveCampaignPreset(cp.name);
                          setCurveStyle(cp.curve);
                        }}
                        className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer active:scale-95 ${
                          active
                            ? "bg-[#111413] border-[#111413] text-[#D4F04F]"
                            : "bg-[#FAF9F5] border-[#E4E0D3] text-[#111413] hover:border-[#111413]/40"
                        }`}
                      >
                        {cp.name}
                      </button>
                    );
                  })}
                  <Link
                    href="/order"
                    className="px-2.5 py-1.5 rounded-xl border border-dashed border-[#E4E0D3] text-[11px] font-semibold text-[#5B625F] hover:text-[#111413] hover:border-[#111413]/40 transition-colors"
                  >
                    YouTube / X / FB / TG →
                  </Link>
                </div>
              </div>

              {/* Clean 5-Tier Package Grid */}
              <div className="space-y-2">
                {/* 1st Priority: Dark-Ink Views Hero Card with Quick-Bump Chips */}
                <div className="p-4 sm:p-5 rounded-2xl bg-[#111413] text-white space-y-3.5 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#D4F04F] text-[#111413] flex items-center justify-center shrink-0">
                        <Eye className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white">
                            Views ({platform})
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-white/10 text-[#D4F04F] text-[10px] font-bold">
                            {plan.rows.length} batches • {plan.durationLabel}
                          </span>
                        </div>
                        <div className="text-[11px] text-white/60 mt-0.5">
                          500 – 1,000,000 • Signals auto-scale to views
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={customViewsText}
                        placeholder="e.g. 5000"
                        onFocus={() => setUseCustomViews(true)}
                        onChange={(e) => handleCustomViewsTextChange(e.target.value)}
                        onBlur={() => {
                          const num = Number(customViewsText);
                          handleCustomViewsChange(Number.isFinite(num) && num >= 500 ? num : 500, true);
                        }}
                        className="w-36 sm:w-40 px-3.5 py-2.5 rounded-xl border border-white/15 bg-white/10 focus:bg-white focus:text-[#111413] text-base font-extrabold text-[#D4F04F] tabular-nums outline-none transition-colors"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                    <span className="text-[11px] text-white/55 font-medium">Quick add</span>
                    <div className="flex items-center gap-1.5">
                      {[1000, 5000, 10000, 25000].map((bump) => (
                        <button
                          key={bump}
                          type="button"
                          onClick={() => {
                            const base = Number(customViewsText) || 0;
                            handleCustomViewsChange(base + bump, true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-[#D4F04F] hover:text-[#111413] text-[11px] font-bold text-white/90 tabular-nums transition-colors duration-150 active:scale-95 cursor-pointer"
                        >
                          +{bump >= 1000 ? `${bump / 1000}K` : bump}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Compact Quick-Pick Tier Pills */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#5B625F]">
                    Presets
                  </span>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {packagesList.map((pkg) => {
                    const isSelected = !useCustomViews && currentPackage.id === pkg.id;
                    const meta = getPresetVisuals(pkg);
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => {
                          handleSelectPackage(pkg.id);
                          setCustomViewsText(String(pkg.views_total ?? 2000));
                        }}
                        className={`relative px-2.5 py-2.5 rounded-xl border text-left transition-all duration-150 cursor-pointer active:scale-[0.97] hover:-translate-y-0.5 ${isSelected
                            ? "bg-[#111413] border-[#111413] text-white shadow-sm"
                            : "bg-white border-[#E4E0D3] hover:border-[#111413]/40 text-[#111413]"
                          }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className={`text-[9px] font-bold uppercase tracking-wider ${isSelected ? "text-[#D4F04F]" : "text-[#5B625F]"}`}>
                            {meta.shortTitle}
                          </span>
                          {meta.isPopular && (
                            <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? "bg-[#D4F04F]" : "bg-[#5E8C1F]"}`} />
                          )}
                        </div>
                        <div className="text-xs font-extrabold tabular-nums leading-tight mt-0.5">
                          {(pkg.views_total ?? 0).toLocaleString()}
                        </div>
                        <div
                          className={`text-[10px] font-semibold tabular-nums mt-0.5 ${isSelected ? "text-white/80" : "text-[#5B625F]"
                            }`}
                        >
                          ₹{(pkg.price_inr ?? 0).toFixed(2)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Engagement Breakdown Header */}
              <div className="pt-3 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#111413]">Engagement Breakdown</h3>
                  <p className="text-[11px] text-[#5B625F]">
                    Toggle signals and inspect per-batch delivery runs
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#111413] text-white text-[11px] font-bold tabular-nums shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D4F04F]" />
                  {[
                    true,
                    addOnLikes,
                    addOnSaves,
                    (currentPackage.base_views ?? 2000) >= 5000 && addOnShares,
                    (currentPackage.base_views ?? 2000) >= 5000 && platform === "TikTok" && addOnReposts,
                    addOnComments,
                  ].filter(Boolean).length}{" "}
                  active
                </span>
              </div>

              {/* Clean Stacked Metric Cards with Expandable Runs Preview */}
              <div className="pt-2 space-y-2.5">
                <MetricScheduleCard
                  title="Views"
                  icon={<Eye className="w-4 h-4" />}
                  accentClass="bg-emerald-50 border-emerald-200 text-emerald-700"
                  badge="BASE"
                  quantity={effectivePackage.views_total || effectivePackage.base_views || 2000}
                  enabled={true}
                  minLabel="500 – 1M • Scheduled delivery"
                  runs={metricRuns.views}
                  startTime={computedStartTime}
                />

                <MetricScheduleCard
                  title="Likes"
                  icon={<Heart className="w-4 h-4" />}
                  accentClass="bg-rose-50 border-rose-200 text-rose-600"
                  quantity={effectivePackage.likes ?? 0}
                  enabled={addOnLikes}
                  onToggle={() => setAddOnLikes(!addOnLikes)}
                  minLabel="Auto-scaled"
                  runs={metricRuns.likes}
                  startTime={computedStartTime}
                />

                <MetricScheduleCard
                  title="Saves"
                  icon={<Bookmark className="w-4 h-4" />}
                  accentClass="bg-amber-50 border-amber-200 text-amber-600"
                  quantity={
                    addOnSaves
                      ? (effectivePackage.saves ?? 0)
                      : ((currentPackage.saves ?? 0) > 0 ? currentPackage.saves! : 20)
                  }
                  enabled={addOnSaves}
                  onToggle={() => setAddOnSaves(!addOnSaves)}
                  minLabel="Peak waves"
                  runs={metricRuns.saves}
                  startTime={computedStartTime}
                />

                {(currentPackage.base_views ?? 2000) >= 5000 && (
                  <>
                    <MetricScheduleCard
                      title="Shares"
                      icon={<Share2 className="w-4 h-4" />}
                      accentClass="bg-sky-50 border-sky-200 text-sky-600"
                      quantity={
                        addOnShares
                          ? (effectivePackage.shares ?? 0)
                          : ((currentPackage.shares ?? 0) > 0 ? currentPackage.shares! : 13)
                      }
                      enabled={addOnShares}
                      onToggle={() => setAddOnShares(!addOnShares)}
                      minLabel="5K+ • Liked waves"
                      runs={metricRuns.shares}
                      startTime={computedStartTime}
                    />

                    {platform === "TikTok" && (
                      <MetricScheduleCard
                        title="Reposts"
                        icon={<Repeat className="w-4 h-4" />}
                        accentClass="bg-indigo-50 border-indigo-200 text-indigo-600"
                        quantity={
                          addOnReposts
                            ? (effectivePackage.reposts ?? 0)
                            : ((currentPackage.reposts ?? 0) > 0 ? currentPackage.reposts! : 11)
                        }
                        enabled={addOnReposts}
                        onToggle={() => setAddOnReposts(!addOnReposts)}
                        minLabel="5K+ • Liked waves"
                        runs={metricRuns.reposts}
                        startTime={computedStartTime}
                      />
                    )}
                  </>
                )}

                <MetricScheduleCard
                  title="Comments"
                  icon={<MessageSquare className="w-4 h-4" />}
                  accentClass="bg-violet-50 border-violet-200 text-violet-600"
                  quantity={Math.max(platform === "Instagram" ? 1 : 5, commentsCount)}
                  enabled={addOnComments}
                  onToggle={() => {
                    const next = !addOnComments;
                    setAddOnComments(next);
                    if (next && platform === "TikTok" && commentsCount < 5) {
                      setCommentsCount(5);
                    }
                  }}
                  minLabel={platform === "Instagram" ? "1 – 200" : "5 – 200"}
                  runs={metricRuns.comments}
                  startTime={computedStartTime}
                >
                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-[#5B625F]">
                      +₹{((commentsCount / 1000) * currentRates.comments).toFixed(2)} for {commentsCount} comments
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[5, 10, 20, 50].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setCommentsCount(preset)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold tabular-nums transition-colors cursor-pointer ${commentsCount === preset
                              ? "bg-[#111413] text-[#D4F04F]"
                              : "bg-[#FAF9F5] border border-[#E4E0D3] text-[#5B625F] hover:text-[#111413]"
                            }`}
                        >
                          {preset}
                        </button>
                      ))}
                      <div className="flex items-center border border-[#E4E0D3] rounded-lg bg-[#FAF9F5] ml-1">
                        <button
                          type="button"
                          onClick={() =>
                            setCommentsCount((c) => Math.max(platform === "Instagram" ? 1 : 5, c - 1))
                          }
                          className="p-1 text-[#5B625F] hover:text-[#111413] cursor-pointer"
                          aria-label="Decrease comments"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2 text-xs font-bold tabular-nums text-[#111413]">
                          {commentsCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => setCommentsCount((c) => Math.min(200, c + 1))}
                          className="p-1 text-[#5B625F] hover:text-[#111413] cursor-pointer"
                          aria-label="Increase comments"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Custom Comments (1 per line) directly below Comments */}
                  <div className="mt-3 p-3.5 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3] space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#111413]">
                          Custom Comments (1 per line)
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#111413] text-[#D4F04F] text-[10px] font-bold">
                          1 line = 1 comment
                        </span>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${customCommentsLines.length >= targetCommentsCount
                            ? "bg-[#D4F04F] text-[#111413]"
                            : "bg-white border border-[#E4E0D3] text-[#111413]"
                          }`}
                      >
                        {customCommentsLines.length} / {targetCommentsCount} comment(s)
                      </span>
                    </div>

                    <textarea
                      rows={4}
                      value={customCommentsText}
                      onChange={handleCommentsChange}
                      onKeyDown={handleCommentsKeyDown}
                      placeholder={`Enter comments line by line:\nSuperb reel bro 🔥\nNice video keep it up ❤️\nLoved the editing 👏`}
                      className="w-full p-3 rounded-xl bg-white border border-[#E4E0D3] focus:border-[#111413] text-xs text-[#111413] placeholder:text-[#5B625F]/50 focus:outline-none resize-y leading-relaxed"
                    />

                    <p className="text-[11px] text-[#5B625F]">
                      1 line = 1 comment
                    </p>
                  </div>
                </MetricScheduleCard>
              </div>
            </section>

            {/* STEP 2: POST LINK, ACCOUNT SIZE & PACING */}
            <section className="bg-white rounded-3xl border border-[#E4E0D3] p-5 sm:p-6 shadow-subtle space-y-5">
              <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-[#E4E0D3]">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-[#111413] text-[#D4F04F] text-xs font-black flex items-center justify-center">
                    2
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-[#111413]">Post Link & Pacing</h2>
                    <p className="text-xs text-[#5B625F]">Paste your public post link and set account size.</p>
                  </div>
                </div>
              </div>

              {/* URL Input */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#111413]">
                  {platform} Post URL <span className="text-[#C4552D]">*</span>
                </label>
                <div className="relative flex items-center">
                  <div className="absolute left-3.5 text-[#5B625F] pointer-events-none">
                    <Link2 className="w-4 h-4" />
                  </div>
                  <input
                    type="url"
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    placeholder={
                      platform === "TikTok"
                        ? "https://www.tiktok.com/@username/video/..."
                        : "https://www.instagram.com/reel/..."
                    }
                    className="w-full pl-10 pr-10 py-3 rounded-2xl bg-[#FAF9F5] focus:bg-white border border-[#E4E0D3] focus:border-[#111413] text-sm text-[#111413] placeholder:text-[#5B625F]/60 focus:outline-none transition-colors"
                  />
                  {previewLoading ? (
                    <div className="absolute right-3.5">
                      <Loader2 className="w-4 h-4 animate-spin text-[#5E8C1F]" />
                    </div>
                  ) : targetUrl ? (
                    <button
                      type="button"
                      onClick={() => {
                        setTargetUrl("");
                        setPreviewData(null);
                      }}
                      className="absolute right-3 p-1 rounded-lg text-[#5B625F] hover:text-[#111413] cursor-pointer"
                      aria-label="Clear link"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Live TikTok Preview Card */}
              <AnimatePresence>
                {previewData && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                    className="p-3 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3] flex items-center gap-3"
                  >
                    {previewData.thumbnailUrl && (
                      <img
                        src={previewData.thumbnailUrl}
                        alt={previewData.title || "Post thumbnail"}
                        className="w-12 h-14 object-cover rounded-xl border border-[#E4E0D3] shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#111413] truncate">
                          @{previewData.authorHandle || previewData.authorName}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#5E8C1F]/10 text-[#5E8C1F]">
                          Public Link Verified
                        </span>
                      </div>
                      <p className="text-xs text-[#5B625F] truncate mt-0.5">
                        {previewData.title || "TikTok video ready for engagement delivery"}
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Followers & Schedule Row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                {/* Account Followers */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#111413] flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#5E8C1F]" />
                      <span>Account Followers</span>
                    </label>
                    <div className="flex items-center gap-1">
                      {[500, 5000, 25000].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setFollowers(val)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${followers === val
                            ? "bg-[#111413] text-[#D4F04F]"
                            : "bg-[#FAF9F5] border border-[#E4E0D3] text-[#5B625F] hover:text-[#111413]"
                            }`}
                        >
                          {val >= 1000 ? `${val / 1000}K` : val}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max="50000000"
                    value={followers}
                    onChange={(e) => setFollowers(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F5] focus:bg-white border border-[#E4E0D3] focus:border-[#111413] text-sm font-semibold tabular-nums text-[#111413] focus:outline-none transition-colors"
                  />
                  <p className="text-[11px] text-[#5B625F]">
                    Calibrates batch speed.{" "}
                    {currentPackage.min_followers_note ? `Note: ${currentPackage.min_followers_note}.` : ""}
                  </p>
                </div>

                {/* Start Timing */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-[#111413] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#5E8C1F]" />
                    <span>Start Timing</span>
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setStartMode("now")}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${startMode === "now"
                        ? "bg-[#111413] border-[#111413] text-[#D4F04F]"
                        : "bg-[#FAF9F5] border-[#E4E0D3] text-[#5B625F] hover:text-[#111413]"
                        }`}
                    >
                      Start Immediately
                    </button>
                    <button
                      type="button"
                      onClick={() => setStartMode("schedule")}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${startMode === "schedule"
                        ? "bg-[#111413] border-[#111413] text-[#D4F04F]"
                        : "bg-[#FAF9F5] border-[#E4E0D3] text-[#5B625F] hover:text-[#111413]"
                        }`}
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Schedule</span>
                    </button>
                  </div>

                  {startMode === "schedule" ? (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <input
                        type="date"
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-[#FAF9F5] border border-[#E4E0D3] text-xs font-semibold text-[#111413] focus:outline-none focus:border-[#111413]"
                      />
                      <input
                        type="time"
                        value={scheduledTime}
                        onChange={(e) => setScheduledTime(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-[#FAF9F5] border border-[#E4E0D3] text-xs font-semibold text-[#111413] focus:outline-none focus:border-[#111413]"
                      />
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#5B625F]">
                      First micro-batch launches on the next 15-minute slot.
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* PER-TYPE ORGANIC DELIVERY PREVIEW */}
            <section className="bg-white/80 backdrop-blur-xl rounded-3xl border border-white/70 ring-1 ring-[#111413]/[0.06] p-5 sm:p-6 shadow-[0_16px_40px_-16px_rgba(17,20,19,0.10),inset_0_1px_0_rgba(255,255,255,0.9)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#111413]">
                    Per-Type Organic Delivery Preview
                  </h3>
                  <p className="text-[11px] text-[#5B625F]">
                    Each active signal runs on its own staggered 15-minute wave schedule
                  </p>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-bold tabular-nums">
                  <span className="px-2.5 py-1 rounded-full bg-[#111413] text-[#D4F04F]">
                    {plan.rows.length} batches
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[#FAF9F5] border border-[#E4E0D3] text-[#111413]">
                    {plan.durationLabel}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {[
                  {
                    label: "Views",
                    qty: plan.totals.views,
                    runs: metricRuns.views.length,
                    icon: Eye,
                    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
                    show: true,
                  },
                  {
                    label: "Likes",
                    qty: plan.totals.likes,
                    runs: metricRuns.likes.length,
                    icon: Heart,
                    cls: "bg-rose-50 text-rose-600 border-rose-200",
                    show: plan.totals.likes > 0,
                  },
                  {
                    label: "Saves",
                    qty: plan.totals.saves,
                    runs: metricRuns.saves.length,
                    icon: Bookmark,
                    cls: "bg-amber-50 text-amber-600 border-amber-200",
                    show: plan.totals.saves > 0,
                  },
                  {
                    label: "Shares",
                    qty: plan.totals.shares,
                    runs: metricRuns.shares.length,
                    icon: Share2,
                    cls: "bg-sky-50 text-sky-600 border-sky-200",
                    show: plan.totals.shares > 0,
                  },
                  {
                    label: "Reposts",
                    qty: plan.totals.reposts,
                    runs: metricRuns.reposts.length,
                    icon: Repeat,
                    cls: "bg-indigo-50 text-indigo-600 border-indigo-200",
                    show: plan.totals.reposts > 0,
                  },
                  {
                    label: "Comments",
                    qty: plan.totals.comments,
                    runs: metricRuns.comments.length,
                    icon: MessageSquare,
                    cls: "bg-violet-50 text-violet-600 border-violet-200",
                    show: plan.totals.comments > 0,
                  },
                ]
                  .filter((item) => item.show)
                  .map((item) => (
                    <div
                      key={item.label}
                      className="p-3 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3] flex items-center gap-3 transition-colors hover:border-[#111413]/25"
                    >
                      <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${item.cls}`}>
                        <item.icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-[#111413] tabular-nums leading-tight">
                          {item.qty.toLocaleString()}
                        </div>
                        <div className="text-[11px] text-[#5B625F] font-medium truncate">
                          {item.label} • {item.runs} runs
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </section>

            {/* TECHY DELIVERY CURVE & PEAK HOURS STUDIO */}
            <section className="bg-white/80 backdrop-blur-xl rounded-3xl border border-white/70 ring-1 ring-[#111413]/[0.06] p-5 sm:p-6 shadow-[0_16px_40px_-16px_rgba(17,20,19,0.10),inset_0_1px_0_rgba(255,255,255,0.9)] space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#111413] text-[#D4F04F] flex items-center justify-center shrink-0">
                    <SlidersHorizontal className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-[#111413]">
                        Delivery Curve &amp; Peak Hours Studio
                      </h3>
                      <span className="px-2 py-0.5 rounded-full bg-[#EAF0D7] text-[#5E8C1F] text-[10px] font-bold uppercase tracking-wide">
                        Live Math
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5B625F]">
                      Fine-tune Day/Night pacing, peak hours, and curve shape in real time
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPacingStudio((v) => !v)}
                  className="px-3 py-1.5 rounded-xl border border-[#E4E0D3] bg-[#FAF9F5] hover:bg-[#F3F0E6] text-[11px] font-bold text-[#111413] cursor-pointer transition-colors"
                >
                  {showPacingStudio ? "Hide" : "Customize"}
                </button>
              </div>

              <AnimatePresence initial={false}>
                {showPacingStudio && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18, ease: EASE_OUT }}
                    className="space-y-4 pt-3 border-t border-[#E4E0D3]"
                  >
                    {/* 1. Day / Night Mode */}
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-[#5B625F] flex items-center gap-1.5">
                        <Sun className="w-3.5 h-3.5 text-amber-500" />
                        <span>Day / Night Pacing</span>
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { id: "circadian", label: "Circadian", sub: "Active day, slow night", icon: Sun },
                          { id: "night_owl", label: "Night Owl", sub: "Late-night boost", icon: Moon },
                          { id: "flat_24_7", label: "24/7 Flat", sub: "No day/night dip", icon: Activity },
                        ].map((opt) => {
                          const active = dayNightMode === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setDayNightMode(opt.id as any)}
                              className={`p-2.5 rounded-xl border text-left transition-all duration-150 cursor-pointer active:scale-[0.98] ${
                                active
                                  ? "bg-[#111413] border-[#111413] text-white shadow-xs"
                                  : "bg-[#FAF9F5] border-[#E4E0D3] hover:border-[#111413]/30 text-[#111413]"
                              }`}
                            >
                              <div className="flex items-center gap-1.5 text-xs font-bold">
                                <opt.icon className={`w-3.5 h-3.5 ${active ? "text-[#D4F04F]" : "text-[#5B625F]"}`} />
                                <span>{opt.label}</span>
                              </div>
                              <div className={`text-[10px] mt-0.5 ${active ? "text-white/65" : "text-[#5B625F]"}`}>
                                {opt.sub}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 2. Peak Hours Window + Curve Shape */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-[#5B625F] flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#5E8C1F]" />
                          <span>Peak Hours (BD)</span>
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {[
                            { id: "auto", label: "Auto Peak" },
                            { id: "morning", label: "Morning 9–1" },
                            { id: "afternoon", label: "Afternoon 2–6" },
                            { id: "evening", label: "Evening 7–11" },
                          ].map((pw) => {
                            const active = peakWindow === pw.id;
                            return (
                              <button
                                key={pw.id}
                                type="button"
                                disabled={dayNightMode === "flat_24_7"}
                                onClick={() => setPeakWindow(pw.id as any)}
                                className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                  active
                                    ? "bg-[#111413] border-[#111413] text-[#D4F04F]"
                                    : "bg-[#FAF9F5] border-[#E4E0D3] text-[#111413] hover:border-[#111413]/30"
                                }`}
                              >
                                {pw.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-1.5 sm:col-span-2">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-[#5B625F] flex items-center gap-1.5">
                          <TrendingUp className="w-3.5 h-3.5 text-[#5E8C1F]" />
                          <span>Growth Graph Presets (12 Curves)</span>
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {[
                            { id: "organic", label: "Natural Organic", desc: "Smooth S-curve ramp", path: "M2 22 C16 21, 28 18, 38 11 C46 5, 52 3, 58 2" },
                            { id: "steady", label: "Steady Linear", desc: "Consistent hourly pace", path: "M2 22 L58 2" },
                            { id: "front_loaded", label: "Fast Start", desc: "Strong push, gentle tail", path: "M2 22 C8 8, 18 5, 58 2" },
                            { id: "viral_surge", label: "Goes Viral", desc: "Slow start, late surge", path: "M2 22 C24 22, 38 19, 58 2" },
                            { id: "whop", label: "Whop", desc: "High plateau + gentle waves", path: "M2 22 C12 14, 22 10, 32 9 C42 8, 50 4, 58 2" },
                            { id: "clipstake", label: "Clipstake", desc: "Two separate bursts", path: "M2 22 C10 13, 18 12, 26 11 C36 10, 44 4, 58 2" },
                            { id: "clipster", label: "Clipster", desc: "Early burst + flat tail", path: "M2 22 C8 6, 18 5, 58 2" },
                            { id: "crosswave", label: "Crosswave", desc: "Repeating crests & dips", path: "M2 22 C12 17, 20 14, 30 11 C40 8, 48 5, 58 2" },
                            { id: "content_rewards", label: "Content Rewards", desc: "Low start, smooth ramp", path: "M2 22 C20 20, 36 14, 58 2" },
                            { id: "overlap", label: "Overlap AI", desc: "Quick rise, steady drip", path: "M2 22 C10 10, 22 7, 58 2" },
                            { id: "genni", label: "Genni", desc: "Rising pulses", path: "M2 22 C14 18, 26 14, 38 10 C48 6, 54 4, 58 2" },
                            { id: "clipping_step", label: "Clipping.net", desc: "Grows in steps", path: "M2 22 L16 17 L28 15 L42 8 L58 2" },
                          ].map((cs) => {
                            const active = curveStyle === cs.id;
                            return (
                              <button
                                key={cs.id}
                                type="button"
                                onClick={() => setCurveStyle(cs.id as CurveStylePreset)}
                                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer active:scale-[0.98] ${
                                  active
                                    ? "bg-[#111413] border-[#111413] text-white shadow-xs"
                                    : "bg-[#FAF9F5] border-[#E4E0D3] text-[#111413] hover:border-[#111413]/35"
                                }`}
                              >
                                <svg viewBox="0 0 60 24" className="w-full h-5 mb-1.5" fill="none">
                                  <path
                                    d={cs.path}
                                    stroke={active ? "#D4F04F" : "#5E8C1F"}
                                    strokeWidth="2.2"
                                    strokeLinecap="round"
                                  />
                                </svg>
                                <div className={`text-[11px] font-bold leading-tight ${active ? "text-[#D4F04F]" : "text-[#111413]"}`}>
                                  {cs.label}
                                </div>
                                <div className={`text-[9px] mt-0.5 leading-tight ${active ? "text-white/65" : "text-[#5B625F]"}`}>
                                  {cs.desc}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Delivery Time Selector */}
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-[#5B625F] flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#5E8C1F]" />
                        <span>Delivery Duration</span>
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: "Auto", hours: undefined },
                          { label: "1h", hours: 1 },
                          { label: "3h", hours: 3 },
                          { label: "6h", hours: 6 },
                          { label: "12h", hours: 12 },
                          { label: "1 day", hours: 24 },
                          { label: "2 days", hours: 48 },
                          { label: "3 days", hours: 72 },
                          { label: "5 days", hours: 120 },
                          { label: "7 days", hours: 168 },
                        ].map((dt) => {
                          const active = deliveryDurationHours === dt.hours;
                          return (
                            <button
                              key={dt.label}
                              type="button"
                              onClick={() => setDeliveryDurationHours(dt.hours)}
                              className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer ${
                                active
                                  ? "bg-[#111413] border-[#111413] text-[#D4F04F]"
                                  : "bg-[#FAF9F5] border-[#E4E0D3] text-[#111413] hover:border-[#111413]/35"
                              }`}
                            >
                              {dt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 3. Night-Time Throttle Slider */}
                    <div className="p-3.5 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#111413]">
                          Off-Peak / Night Throttle
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-[#111413] text-[#D4F04F] text-[10px] font-bold tabular-nums">
                            {dayNightMode === "flat_24_7" ? "0% (Disabled)" : `-${nightThrottlePct}% dip`}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setDayNightMode("circadian");
                              setPeakWindow("auto");
                              setCurveStyle("organic");
                              setNightThrottlePct(45);
                            }}
                            className="text-[10px] font-bold text-[#5B625F] hover:text-[#111413] underline cursor-pointer"
                          >
                            Reset
                          </button>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={80}
                        step={5}
                        disabled={dayNightMode === "flat_24_7"}
                        value={nightThrottlePct}
                        onChange={(e) => setNightThrottlePct(Number(e.target.value))}
                        className="w-full accent-[#111413] cursor-pointer disabled:opacity-40"
                      />
                      <div className="flex justify-between text-[10px] text-[#5B625F] font-medium">
                        <span>0% (Full speed at night)</span>
                        <span>45% (Natural)</span>
                        <span>80% (Sleepy night)</span>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>

            {/* STEP 3: LIVE GROWTH CURVE PREVIEW */}
            <LiveOrganicGrowthPreview
              plan={plan}
              startDate={computedStartTime}
              isAdmin={isAdmin}
              onNewPattern={handleNewPattern}
            />
          </div>

          {/* RIGHT COLUMN: STICKY ORDER SUMMARY & LAUNCH */}
          <aside className="lg:col-span-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto space-y-4">
            <div className="bg-white/85 backdrop-blur-xl rounded-3xl border border-white/70 ring-1 ring-[#111413]/[0.07] p-5 sm:p-6 shadow-[0_20px_48px_-18px_rgba(17,20,19,0.14),inset_0_1px_0_rgba(255,255,255,0.9)] space-y-5">
              <div className="flex items-center justify-between pb-3.5 border-b border-[#E4E0D3]">
                <h2 className="text-base font-bold text-[#111413]">Campaign Summary</h2>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#111413] text-[#D4F04F]">
                  {platform}
                </span>
              </div>

              {/* Selected Plan Overview */}
              <div className="p-3.5 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#111413]">
                    {activePresetMeta.tierBadge} {activePresetMeta.shortTitle}
                  </span>
                  <span className="text-[11px] font-semibold text-[#5E8C1F]">
                    {plan.durationLabel} ramp
                  </span>
                </div>
                <div className="text-[11px] text-[#5B625F] space-y-0.5">
                  <div className="flex justify-between">
                    <span>Starts:</span>
                    <span className="font-semibold text-[#111413]">{formatBdTime(computedStartTime)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Est. Finish:</span>
                    <span className="font-semibold text-[#111413]">{formatBdTime(finishTime)}</span>
                  </div>
                </div>
              </div>

              {/* Deliverables */}
              <div className="space-y-2 text-xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#5B625F]">
                  Included Deliverables
                </span>
                <div className="divide-y divide-[#E4E0D3]/60 border border-[#E4E0D3] rounded-2xl px-3.5 bg-white">
                  <div className="py-2 flex items-center justify-between">
                    <span className="text-[#5B625F] flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-[#2F6B3A]" /> Views
                    </span>
                    <span className="font-bold text-[#111413] tabular-nums">
                      {plan.totals.views.toLocaleString()}
                    </span>
                  </div>
                  {plan.totals.likes > 0 && (
                    <div className="py-2 flex items-center justify-between">
                      <span className="text-[#5B625F] flex items-center gap-1.5">
                        <Heart className="w-3.5 h-3.5 text-[#C4552D]" /> Likes
                      </span>
                      <span className="font-bold text-[#111413] tabular-nums">
                        {plan.totals.likes.toLocaleString()}
                      </span>
                    </div>
                  )}
                  {plan.totals.saves > 0 && (
                    <div className="py-2 flex items-center justify-between">
                      <span className="text-[#5B625F] flex items-center gap-1.5">
                        <Bookmark className="w-3.5 h-3.5 text-[#E0A030]" /> Saves
                      </span>
                      <span className="font-bold text-[#111413] tabular-nums">
                        {plan.totals.saves.toLocaleString()}
                      </span>
                    </div>
                  )}
                  {plan.totals.shares > 0 && (
                    <div className="py-2 flex items-center justify-between">
                      <span className="text-[#5B625F] flex items-center gap-1.5">
                        <Share2 className="w-3.5 h-3.5 text-[#7C5CBF]" /> Shares
                      </span>
                      <span className="font-bold text-[#111413] tabular-nums">
                        {plan.totals.shares.toLocaleString()}
                      </span>
                    </div>
                  )}
                  {plan.totals.reposts > 0 && (
                    <div className="py-2 flex items-center justify-between">
                      <span className="text-[#5B625F] flex items-center gap-1.5">
                        <Repeat className="w-3.5 h-3.5 text-[#2A9D8F]" /> Reposts
                      </span>
                      <span className="font-bold text-[#111413] tabular-nums">
                        {plan.totals.reposts.toLocaleString()}
                      </span>
                    </div>
                  )}
                  {plan.totals.comments > 0 && (
                    <div className="py-2 flex items-center justify-between">
                      <span className="text-[#5B625F] flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-[#3D82A2]" /> Comments
                      </span>
                      <span className="font-bold text-[#111413] tabular-nums">
                        {plan.totals.comments.toLocaleString()}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Price Calculation */}
              <div className="space-y-2 pt-1 border-t border-[#E4E0D3] text-xs">
                <div className="flex justify-between text-[#5B625F]">
                  <span>Base Package</span>
                  <span className="font-semibold text-[#111413] tabular-nums">₹{basePackagePrice.toFixed(2)}</span>
                </div>
                {addOnsTotalPrice > 0 && (
                  <div className="flex justify-between text-[#5B625F]">
                    <span>Additional Signals</span>
                    <span className="font-semibold text-[#111413] tabular-nums">+₹{addOnsTotalPrice.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex items-baseline justify-between pt-2 border-t border-[#E4E0D3]">
                  <span className="text-sm font-bold text-[#111413]">Total</span>
                  <motion.span
                    key={totalCampaignPriceInr.toFixed(2)}
                    initial={{ opacity: 0.6, y: -3 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                    className="text-2xl font-black text-[#111413] tabular-nums tracking-tight"
                  >
                    ₹{totalCampaignPriceInr.toFixed(2)}
                  </motion.span>
                </div>
              </div>

              {/* Wallet Check */}
              <div
                className={`p-3 rounded-2xl border text-xs flex items-center justify-between ${hasSufficientFunds
                  ? "bg-[#FAF9F5] border-[#E4E0D3] text-[#111413]"
                  : "bg-[#FFFBEB] border-[#F59E0B]/40 text-[#92400E]"
                  }`}
              >
                <div className="flex items-center gap-2">
                  <Wallet className={`w-4 h-4 ${hasSufficientFunds ? "text-[#5E8C1F]" : "text-[#D97706]"}`} />
                  <span className="font-medium">Wallet</span>
                </div>
                <div className="text-right tabular-nums">
                  <span className="font-bold">₹{walletBalance.toFixed(2)}</span>
                  {!hasSufficientFunds && (
                    <span className="block text-[10px] font-semibold">Need ₹{shortfallInr.toFixed(2)} more</span>
                  )}
                </div>
              </div>

              {/* Agreement */}
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={agreedToTerms}
                  onChange={(e) => setAgreedToTerms(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-[#E4E0D3] accent-[#111413] cursor-pointer"
                />
                <span className="text-[11px] text-[#5B625F] leading-snug">
                  I confirm gradual, view-paced batch execution for this public link.
                </span>
              </label>

              {/* Primary CTA */}
              {renderCtaButton(false)}
            </div>

          </aside>

          {/* STICKY MOBILE / TABLET FLOATING CHECKOUT BAR */}
          <div className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-white/95 backdrop-blur-md border-t border-[#E4E0D3] px-4 py-3 shadow-dropdown">
            <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#5B625F] truncate">
                  {platform} • {plan.totals.views.toLocaleString()} views • {plan.durationLabel}
                </div>
                <div className="text-base font-black text-[#111413] tabular-nums leading-tight">
                  ₹{totalCampaignPriceInr.toFixed(2)}
                </div>
              </div>

              <div className="shrink-0">{renderCtaButton(true)}</div>
            </div>
          </div>
        </form>
      </div>
    </MotionConfig>
  );
}
