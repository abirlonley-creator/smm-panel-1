"use client";

import React, { useState, useRef, useMemo, useCallback } from "react";
import {
  Activity,
  RefreshCw,
  Clock,
  TrendingUp,
  Download,
  Filter,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Layers,
  Heart,
  Bookmark,
  Share2,
  MessageCircle,
  Eye,
  Repeat,
  Info,
  Lock,
  ShieldCheck,
} from "lucide-react";
import {
  PlanObject,
  PlanRow,
  TrendPoint,
} from "@/lib/engagement/deterministic-pattern-engine";

export interface LiveOrganicGrowthPreviewProps {
  plan: PlanObject;
  startDate?: Date;
  isAdmin?: boolean;
  onNewPattern?: () => void;
  onSelectTemplate?: (templateNumber: number) => void;
}

export function LiveOrganicGrowthPreview({
  plan,
  startDate = new Date(),
  isAdmin = false,
  onNewPattern,
  onSelectTemplate,
}: LiveOrganicGrowthPreviewProps) {
  const [showEngagementOverlay, setShowEngagementOverlay] = useState(true);
  const [showScheduleModal, setShowScheduleModal] = useState(true);
  const [filterType, setFilterType] = useState<
    "ALL" | "VIEWS_ONLY" | "LIKES" | "SAVES" | "REPOSTS" | "SHARES" | "COMMENTS"
  >("ALL");
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null);
  const [hoveredRowIndex, setHoveredRowIndex] = useState<number | null>(null);
  const [templateInput, setTemplateInput] = useState<string>("335");
  const [isGenerating, setIsGenerating] = useState(false);
  const [mobileGraphView, setMobileGraphView] = useState<"detailed" | "fit">("detailed");
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // SVG dimensions (Spec: 900 x 320)
  const SVG_WIDTH = 900;
  const SVG_HEIGHT = 320;
  const padLeft = 60;
  const padRight = 55;
  const padTop = 35;
  const padBottom = 45;

  const plotWidth = SVG_WIDTH - padLeft - padRight;
  const plotHeight = SVG_HEIGHT - padTop - padBottom;
  const baselineY = padTop + plotHeight;
  const totalMinutes = Math.max(60, plan.totalDurationMinutes);

  const viewsTotal = Math.max(1, plan.totals.views);
  const maxEngagement = Math.max(
    10,
    plan.totals.likes,
    plan.totals.saves,
    plan.totals.reposts,
    plan.totals.shares,
    plan.totals.comments
  );

  const peakViewBatch = useMemo(
    () => Math.max(1, ...plan.rows.map((r) => r.views)),
    [plan.rows]
  );

  // Coordinate mappers
  const getX = useCallback(
    (minute: number) => {
      const clamped = Math.max(0, Math.min(totalMinutes, minute));
      return padLeft + (clamped / totalMinutes) * plotWidth;
    },
    [totalMinutes, plotWidth, padLeft]
  );

  const getYViews = useCallback(
    (val: number) => {
      const fraction = Math.max(0, Math.min(1, val / viewsTotal));
      return baselineY - fraction * plotHeight;
    },
    [viewsTotal, baselineY, plotHeight]
  );

  const getYEng = useCallback(
    (val: number) => {
      const fraction = maxEngagement > 0 ? Math.max(0, Math.min(1, val / maxEngagement)) : 0;
      return baselineY - fraction * (plotHeight * 0.88);
    },
    [maxEngagement, baselineY, plotHeight]
  );

  // Monotone-safe smooth cubic Bezier path builder (prevents overshoot on flat segments)
  const buildSmoothPath = useCallback(
    (pts: Array<{ x: number; y: number }>) => {
      if (pts.length === 0) return "";
      if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
      let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[Math.min(pts.length - 1, i + 2)];
        const dx = p2.x - p1.x;
        if (dx <= 0.01) {
          d += ` L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
          continue;
        }
        // Tangent slopes
        let m1 = p2.x - p0.x > 0 ? (p2.y - p0.y) / (p2.x - p0.x) : 0;
        let m2 = p3.x - p1.x > 0 ? (p3.y - p1.y) / (p3.x - p1.x) : 0;
        const sec = (p2.y - p1.y) / dx;
        if (Math.abs(sec) < 1e-6) {
          m1 = 0;
          m2 = 0;
        } else {
          if (m1 * sec <= 0) m1 = 0;
          if (m2 * sec <= 0) m2 = 0;
          const a = m1 / sec;
          const b = m2 / sec;
          const s = a * a + b * b;
          if (s > 9) {
            const t = 3 / Math.sqrt(s);
            m1 = t * a * sec;
            m2 = t * b * sec;
          }
        }
        const h = dx / 3;
        const cp1x = p1.x + h;
        const cp1y = Math.min(baselineY, p1.y + m1 * h);
        const cp2x = p2.x - h;
        const cp2y = Math.min(baselineY, p2.y - m2 * h);
        d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
      }
      return d;
    },
    [baselineY]
  );

  // 1. Continuous faint background trend curve C(t)
  const trendCurvePath = useMemo(() => {
    if (!plan.trendCurve || plan.trendCurve.length === 0) return "";
    const pts = [
      { x: padLeft, y: baselineY },
      ...plan.trendCurve.map((pt) => ({ x: getX(pt.minuteOffset), y: getYViews(pt.cumulativeViews) })),
    ];
    return buildSmoothPath(pts);
  }, [plan.trendCurve, getX, getYViews, padLeft, baselineY, buildSmoothPath]);

  // 2. Smooth Monotonic Cumulative Views Curve through each row's batch point
  const viewsLinePath = useMemo(() => {
    if (!plan.rows || plan.rows.length === 0) return "";
    const pts = [
      { x: padLeft, y: baselineY },
      ...plan.rows.map((r) => ({ x: getX(r.minuteOffset), y: getYViews(r.cumulativeViews) })),
    ];
    return buildSmoothPath(pts);
  }, [plan.rows, getX, getYViews, padLeft, baselineY, buildSmoothPath]);

  // Area under views curve
  const viewsAreaPath = useMemo(() => {
    if (!viewsLinePath || plan.rows.length === 0) return "";
    const lastRow = plan.rows[plan.rows.length - 1];
    const lastX = getX(lastRow.minuteOffset);
    return `${viewsLinePath} L ${lastX.toFixed(1)} ${baselineY.toFixed(1)} L ${padLeft.toFixed(1)} ${baselineY.toFixed(1)} Z`;
  }, [viewsLinePath, plan.rows, getX, baselineY, padLeft]);

  // 3. Engagement Cumulative Curves (plotted against Right Y-axis)
  const likesPath = useMemo(() => {
    if (plan.totals.likes === 0 || !plan.rows || plan.rows.length === 0) return "";
    const pts = [
      { x: padLeft, y: baselineY },
      ...plan.rows.map((r) => ({ x: getX(r.minuteOffset), y: getYEng(r.cumulativeLikes) })),
    ];
    return buildSmoothPath(pts);
  }, [plan.rows, plan.totals.likes, getX, getYEng, padLeft, baselineY, buildSmoothPath]);

  const savesPath = useMemo(() => {
    if (plan.totals.saves === 0 || !plan.rows || plan.rows.length === 0) return "";
    const pts = [
      { x: padLeft, y: baselineY },
      ...plan.rows.map((r) => ({ x: getX(r.minuteOffset), y: getYEng(r.cumulativeSaves) })),
    ];
    return buildSmoothPath(pts);
  }, [plan.rows, plan.totals.saves, getX, getYEng, padLeft, baselineY, buildSmoothPath]);

  const repostsPath = useMemo(() => {
    if (plan.totals.reposts === 0 || !plan.rows || plan.rows.length === 0) return "";
    const pts = [
      { x: padLeft, y: baselineY },
      ...plan.rows.map((r) => ({ x: getX(r.minuteOffset), y: getYEng(r.cumulativeReposts) })),
    ];
    return buildSmoothPath(pts);
  }, [plan.rows, plan.totals.reposts, getX, getYEng, padLeft, baselineY, buildSmoothPath]);

  const sharesPath = useMemo(() => {
    if (plan.totals.shares === 0 || !plan.rows || plan.rows.length === 0) return "";
    const pts = [
      { x: padLeft, y: baselineY },
      ...plan.rows.map((r) => ({ x: getX(r.minuteOffset), y: getYEng(r.cumulativeShares) })),
    ];
    return buildSmoothPath(pts);
  }, [plan.rows, plan.totals.shares, getX, getYEng, padLeft, baselineY, buildSmoothPath]);

  const commentsPath = useMemo(() => {
    if (plan.totals.comments === 0 || !plan.rows || plan.rows.length === 0) return "";
    const pts = [
      { x: padLeft, y: baselineY },
      ...plan.rows.map((r) => ({ x: getX(r.minuteOffset), y: getYEng(r.cumulativeComments) })),
    ];
    return buildSmoothPath(pts);
  }, [plan.rows, plan.totals.comments, getX, getYEng, padLeft, baselineY, buildSmoothPath]);

  // Left Y-Axis Ticks (Views)
  const leftYTicks = useMemo(() => {
    return [0, 0.25, 0.5, 0.75, 1.0].map((frac) => {
      const val = Math.round(viewsTotal * frac);
      let label = `${val}`;
      if (val >= 1000) {
        label = frac === 1.0 || val % 1000 === 0
          ? `${(val / 1000).toFixed(0)}k`
          : `${(val / 1000).toFixed(1)}k`;
      }
      return {
        val,
        label,
        y: baselineY - frac * plotHeight,
      };
    });
  }, [viewsTotal, baselineY, plotHeight]);

  // Right Y-Axis Ticks (Engagement)
  const rightYTicks = useMemo(() => {
    return [0, 0.33, 0.66, 1.0].map((frac) => {
      const val = Math.round(maxEngagement * frac);
      return {
        val,
        label: `${val}`,
        y: baselineY - frac * (plotHeight * 0.88),
      };
    });
  }, [maxEngagement, baselineY, plotHeight]);

  // Bottom Timeline Labels
  const timeLabels = useMemo(() => {
    const count = 9;
    const labels: Array<{ x: number; text: string }> = [];
    for (let i = 0; i < count; i++) {
      const frac = i / (count - 1);
      const minute = frac * totalMinutes;
      const targetDate = new Date(startDate.getTime() + minute * 60 * 1000);
      const text = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Dhaka",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(targetDate);
      labels.push({ x: getX(minute), text });
    }
    return labels;
  }, [totalMinutes, startDate, getX]);

  // Row filtering counts and list
  const filteredRows = useMemo(() => {
    if (filterType === "ALL") return plan.rows;
    if (filterType === "VIEWS_ONLY") {
      return plan.rows.filter(
        (r) =>
          r.likes === 0 &&
          r.saves === 0 &&
          r.reposts === 0 &&
          r.shares === 0 &&
          r.comments === 0
      );
    }
    if (filterType === "LIKES") return plan.rows.filter((r) => r.likes > 0);
    if (filterType === "SAVES") return plan.rows.filter((r) => r.saves > 0);
    if (filterType === "REPOSTS") return plan.rows.filter((r) => r.reposts > 0);
    if (filterType === "SHARES") return plan.rows.filter((r) => r.shares > 0);
    if (filterType === "COMMENTS") return plan.rows.filter((r) => r.comments > 0);
    return plan.rows;
  }, [plan.rows, filterType]);

  const countsByFilter = useMemo(() => {
    const viewsOnly = plan.rows.filter(
      (r) =>
        r.likes === 0 &&
        r.saves === 0 &&
        r.reposts === 0 &&
        r.shares === 0 &&
        r.comments === 0
    ).length;
    return {
      all: plan.rows.length,
      viewsOnly,
      likes: plan.rows.filter((r) => r.likes > 0).length,
      saves: plan.rows.filter((r) => r.saves > 0).length,
      reposts: plan.rows.filter((r) => r.reposts > 0).length,
      shares: plan.rows.filter((r) => r.shares > 0).length,
      comments: plan.rows.filter((r) => r.comments > 0).length,
    };
  }, [plan.rows]);

  // Check if a row matches the current filter
  const isRowMatchingFilter = useCallback(
    (r: PlanRow) => {
      if (filterType === "ALL") return true;
      if (filterType === "VIEWS_ONLY") {
        return (
          r.likes === 0 &&
          r.saves === 0 &&
          r.reposts === 0 &&
          r.shares === 0 &&
          r.comments === 0
        );
      }
      if (filterType === "LIKES") return r.likes > 0;
      if (filterType === "SAVES") return r.saves > 0;
      if (filterType === "REPOSTS") return r.reposts > 0;
      if (filterType === "SHARES") return r.shares > 0;
      if (filterType === "COMMENTS") return r.comments > 0;
      return true;
    },
    [filterType]
  );

  // Active highlighted row (hovered takes priority, else selected)
  const activeRow = useMemo(() => {
    const idx = hoveredRowIndex ?? selectedRowIndex;
    if (idx === null || idx === undefined) return null;
    return plan.rows.find((r) => r.index === idx) || null;
  }, [hoveredRowIndex, selectedRowIndex, plan.rows]);

  // Pointer hover on SVG to find nearest row
  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_WIDTH;

    if (svgX < padLeft - 10 || svgX > padLeft + plotWidth + 10) {
      setHoveredRowIndex(null);
      return;
    }

    // Find nearest row by x
    let nearestIdx = 0;
    let minDiff = Infinity;
    for (const r of plan.rows) {
      const rx = getX(r.minuteOffset);
      const diff = Math.abs(rx - svgX);
      if (diff < minDiff) {
        minDiff = diff;
        nearestIdx = r.index;
      }
    }
    setHoveredRowIndex(nearestIdx);
  };

  // CSV Export (Section 5)
  const handleDownloadCsv = () => {
    const headers = [
      "batch_number",
      "minute_offset",
      "clock_time_bd",
      "views",
      "cum_views",
      "likes",
      "cum_likes",
      "saves",
      "cum_saves",
      "reposts",
      "cum_reposts",
      "shares",
      "cum_shares",
      "comments",
      "cum_comments",
    ];

    const csvRows = plan.rows.map((r) => [
      r.index + 1,
      r.minuteOffset,
      r.clockTime,
      r.views,
      r.cumulativeViews,
      r.likes,
      r.cumulativeLikes,
      r.saves,
      r.cumulativeSaves,
      r.reposts,
      r.cumulativeReposts,
      r.shares,
      r.cumulativeShares,
      r.comments,
      r.cumulativeComments,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...csvRows.map((e) => e.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `aurasmm-plan-${plan.seed.slice(0, 8)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleNewPatternClick = () => {
    setIsGenerating(true);
    if (onNewPattern) onNewPattern();
    setTimeout(() => setIsGenerating(false), 250);
  };

  return (
    <div className="bg-white rounded-3xl border border-[#E4E0D3] p-4 sm:p-6 shadow-subtle space-y-4 font-sans select-none">
      {/* 1. CLEAN TOP HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-[#E4E0D3]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl bg-[#111413] text-[#D4F04F] flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4 stroke-[2.2]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-[#111413] tracking-tight">
                Live Delivery Curve
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[#F3F1EA] text-[#5B625F] border border-[#E4E0D3]">
                #{plan.seed.slice(0, 6)}
              </span>
            </div>
            <p className="text-xs text-[#5B625F]">
              {plan.durationLabel} finish • {plan.rows.length} micro-batches on a 15-min grid
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!isAdmin || !adminUnlocked ? (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAF9F5] border border-[#E4E0D3] text-xs font-semibold text-[#5B625F]">
              <Lock className="w-3.5 h-3.5 text-[#5E8C1F]" />
              <span>Algorithmic Lock</span>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setShowEngagementOverlay(!showEngagementOverlay)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors border cursor-pointer ${
                  showEngagementOverlay
                    ? "bg-[#111413] text-[#D4F04F] border-[#111413]"
                    : "bg-[#FAF9F5] text-[#5B625F] border-[#E4E0D3] hover:text-[#111413]"
                }`}
              >
                {showEngagementOverlay ? "Signals: On" : "Signals: Off"}
              </button>

              <button
                type="button"
                onClick={handleNewPatternClick}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#FAF9F5] hover:bg-[#F3F1EA] border border-[#E4E0D3] text-[#111413] flex items-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer"
                title="Generate a fresh organic delivery curve"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    isGenerating ? "animate-spin text-[#5E8C1F]" : "text-[#5B625F]"
                  }`}
                />
                <span>Shuffle Curve</span>
              </button>

              {isAdmin && (
                <div className="flex items-center gap-1.5 pl-1">
                  <span className="text-[11px] font-semibold text-[#5B625F]">#</span>
                  <input
                    type="number"
                    min="1"
                    max="999"
                    value={templateInput}
                    onChange={(e) => {
                      setTemplateInput(e.target.value);
                      const num = parseInt(e.target.value, 10);
                      if (!isNaN(num) && onSelectTemplate) onSelectTemplate(num);
                    }}
                    className="w-14 px-2 py-1 rounded-xl bg-[#FAF9F5] border border-[#E4E0D3] text-xs font-bold text-[#111413] text-center focus:outline-none focus:border-[#111413]"
                    title="Admin: Template seed index"
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* 2. COMPACT ACTIVE METRIC LEGEND (only included deliverables) */}
      <div className="flex items-center flex-wrap gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#2F6B3A]/10 text-[#2F6B3A] font-semibold border border-[#2F6B3A]/20">
          <span className="w-2 h-2 rounded-full bg-[#2F6B3A]" />
          <span className="tabular-nums">{plan.totals.views.toLocaleString()}</span>
          <span className="font-normal opacity-80">Views</span>
        </span>

        {plan.totals.likes > 0 && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF9F5] text-[#111413] font-semibold border border-[#E4E0D3]">
            <span className="w-2 h-2 rounded-full bg-[#C4552D]" />
            <span className="tabular-nums">{plan.totals.likes.toLocaleString()}</span>
            <span className="font-normal text-[#5B625F]">Likes</span>
          </span>
        )}

        {plan.totals.saves > 0 && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF9F5] text-[#111413] font-semibold border border-[#E4E0D3]">
            <span className="w-2 h-2 rounded-full bg-[#E0A030]" />
            <span className="tabular-nums">{plan.totals.saves.toLocaleString()}</span>
            <span className="font-normal text-[#5B625F]">Saves</span>
          </span>
        )}

        {plan.totals.reposts > 0 && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF9F5] text-[#111413] font-semibold border border-[#E4E0D3]">
            <span className="w-2 h-2 rounded-full bg-[#2A9D8F]" />
            <span className="tabular-nums">{plan.totals.reposts.toLocaleString()}</span>
            <span className="font-normal text-[#5B625F]">Reposts</span>
          </span>
        )}

        {plan.totals.shares > 0 && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF9F5] text-[#111413] font-semibold border border-[#E4E0D3]">
            <span className="w-2 h-2 rounded-full bg-[#7C5CBF]" />
            <span className="tabular-nums">{plan.totals.shares.toLocaleString()}</span>
            <span className="font-normal text-[#5B625F]">Shares</span>
          </span>
        )}

        {plan.totals.comments > 0 && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF9F5] text-[#111413] font-semibold border border-[#E4E0D3]">
            <span className="w-2 h-2 rounded-full bg-[#3D82A2]" />
            <span className="tabular-nums">{plan.totals.comments.toLocaleString()}</span>
            <span className="font-normal text-[#5B625F]">Comments</span>
          </span>
        )}
      </div>

      {/* 3. INTERACTIVE GROWTH SVG & 4. COLLAPSIBLE BATCH TABLE (Admin Only) */}
      {!isAdmin || !adminUnlocked ? (
        <div className="p-8 rounded-3xl bg-[#FAF9F5] border border-[#E4E0D3] flex flex-col items-center justify-center text-center space-y-4 shadow-subtle">
          <div className="w-14 h-14 rounded-2xl bg-[#111413] flex items-center justify-center text-[#D4F04F] shadow-md ring-4 ring-[#D4F04F]/20">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1.5 max-w-lg">
            <div className="flex items-center justify-center gap-2">
              <h3 className="text-sm sm:text-base font-bold text-[#111413]">
                Delivery Graph &amp; Batch Schedule Protected
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EAF0D7] text-[#5E8C1F] border border-[#D4F04F]/60">
                LOCKED
              </span>
            </div>
            <p className="text-xs text-[#5B625F] leading-relaxed">
              Batch delivery schedule, view wave intervals, and individual micro-counts are locked to protect proprietary anti-bot routing algorithms. Both TikTok &amp; Instagram services execute dynamically with organic variance.
            </p>
          </div>

          <div className="flex items-center gap-2 pt-1 flex-wrap justify-center text-[11px] font-semibold text-[#111413]">
            <span className="px-3 py-1.5 rounded-xl bg-white border border-[#E4E0D3] flex items-center gap-1.5 shadow-2xs">
              ⚡ <span>{plan.rows.length} Micro-Batches</span>
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-white border border-[#E4E0D3] flex items-center gap-1.5 shadow-2xs">
              ⏱ <span>{plan.chips?.durationLabel || plan.durationLabel || "~10 Hours"} Gradual Delivery</span>
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-white border border-[#E4E0D3] flex items-center gap-1.5 shadow-2xs">
              🛡 <span>Anti-Bot Shuffling Active</span>
            </span>
          </div>

          {isAdmin && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setAdminUnlocked(true)}
                className="px-4 py-2 rounded-xl bg-[#111413] hover:bg-[#1B201E] text-[#D4F04F] text-xs font-bold transition-all cursor-pointer flex items-center gap-2 shadow-sm active:scale-95"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Admin: Unlock Graph &amp; Batch Schedule</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {isAdmin && (
            <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#EAF0D7] border border-[#D4F04F]/50 text-xs font-semibold text-[#111413]">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#5E8C1F]" />
                <span>Admin Blueprint Inspection Mode (Unlocked)</span>
              </span>
              <button
                type="button"
                onClick={() => setAdminUnlocked(false)}
                className="text-[11px] font-bold text-[#C4552D] hover:underline cursor-pointer"
              >
                Re-lock Blueprint
              </button>
            </div>
          )}
          {/* 3. INTERACTIVE GROWTH SVG */}
      <div className="relative w-full bg-[#FAF9F5] rounded-2xl border border-[#E4E0D3] p-2.5 sm:p-4 space-y-2">
        {/* Mobile View Switcher */}
        <div className="sm:hidden flex items-center justify-between px-1 text-xs text-[#5B625F]">
          <div className="inline-flex rounded-lg bg-[#F3F1EA] p-0.5 border border-[#E4E0D3]">
            <button
              type="button"
              onClick={() => setMobileGraphView("fit")}
              className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                mobileGraphView === "fit"
                  ? "bg-[#111413] text-[#D4F04F]"
                  : "text-[#5B625F]"
              }`}
            >
              Fit Screen
            </button>
            <button
              type="button"
              onClick={() => setMobileGraphView("detailed")}
              className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                mobileGraphView === "detailed"
                  ? "bg-[#111413] text-[#D4F04F]"
                  : "text-[#5B625F]"
              }`}
            >
              Scroll Timeline
            </button>
          </div>
          <span className="text-[10px] text-[#5B625F]">Tap curve to inspect</span>
        </div>

        <div
          className={`w-full ${
            mobileGraphView === "detailed"
              ? "overflow-x-auto pb-1 -mx-0.5 px-0.5 scrollbar-thin sm:overflow-visible sm:pb-0"
              : "overflow-hidden sm:overflow-visible"
          }`}
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            className={`${
              mobileGraphView === "detailed"
                ? "min-w-[650px] sm:min-w-0 w-full h-[220px] sm:h-68 touch-pan-x sm:touch-auto"
                : "w-full h-auto aspect-[900/320]"
            } cursor-crosshair font-sans overflow-visible select-none`}
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setHoveredRowIndex(null)}
            onClick={(e) => {
              if (!svgRef.current) return;
              const rect = svgRef.current.getBoundingClientRect();
              const svgX = ((e.clientX - rect.left) / rect.width) * SVG_WIDTH;
              let nearestIdx = 0;
              let minDiff = Infinity;
              for (const r of plan.rows) {
                const rx = getX(r.minuteOffset);
                const diff = Math.abs(rx - svgX);
                if (diff < minDiff) {
                  minDiff = diff;
                  nearestIdx = r.index;
                }
              }
              setSelectedRowIndex(nearestIdx);
              setHoveredRowIndex(nearestIdx);
            }}
          >
            <defs>
              <linearGradient id="viewsGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2F6B3A" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#2F6B3A" stopOpacity="0.01" />
              </linearGradient>

              <filter id="tooltipShadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="4" stdDeviation="6" floodOpacity="0.12" />
              </filter>
            </defs>

            {/* Left Y-Axis Grid */}
            {leftYTicks.map((tick, i) => (
              <g key={`ly-${i}`}>
                <line
                  x1={padLeft}
                  y1={tick.y}
                  x2={padLeft + plotWidth}
                  y2={tick.y}
                  stroke="#E4E0D3"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 8}
                  y={tick.y + 3.5}
                  textAnchor="end"
                  className="fill-[#5B625F] text-[10px] font-semibold font-sans"
                >
                  {tick.label}
                </text>
              </g>
            ))}

            {/* Right Y-Axis Grid Labels */}
            {showEngagementOverlay &&
              rightYTicks.map((tick, i) => (
                <g key={`ry-${i}`}>
                  <text
                    x={padLeft + plotWidth + 8}
                    y={tick.y + 3.5}
                    textAnchor="start"
                    className="fill-[#C4552D] text-[9.5px] font-mono font-semibold"
                  >
                    {tick.label}
                  </text>
                </g>
              ))}

            {/* Baseline Axis */}
            <line
              x1={padLeft}
              y1={baselineY}
              x2={padLeft + plotWidth}
              y2={baselineY}
              stroke="#E4E0D3"
              strokeWidth="1.5"
            />

            {/* Axis Labels */}
            <text
              x={padLeft - 8}
              y={padTop - 12}
              textAnchor="end"
              className="fill-[#2F6B3A] text-[10px] font-bold uppercase tracking-wider font-sans"
            >
              Views
            </text>
            {showEngagementOverlay && (
              <text
                x={padLeft + plotWidth + 8}
                y={padTop - 12}
                textAnchor="start"
                className="fill-[#C4552D] text-[10px] font-bold uppercase tracking-wider font-sans"
              >
                Signals
              </text>
            )}

            {/* Continuous Trend Curve */}
            {trendCurvePath && (
              <path
                d={trendCurvePath}
                fill="none"
                stroke="#D8D4C7"
                strokeWidth="1.5"
                strokeDasharray="2 2"
                opacity="0.7"
              />
            )}

            {/* Views Area & Line */}
            {viewsAreaPath && <path d={viewsAreaPath} fill="url(#viewsGrad)" />}
            {viewsLinePath && (
              <path
                d={viewsLinePath}
                fill="none"
                stroke="#2F6B3A"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Secondary Signal Curves */}
            {showEngagementOverlay && (
              <>
                {repostsPath && (
                  <path d={repostsPath} fill="none" stroke="#2A9D8F" strokeWidth="1.5" strokeDasharray="4 3" />
                )}
                {sharesPath && (
                  <path d={sharesPath} fill="none" stroke="#7C5CBF" strokeWidth="1.5" strokeDasharray="4 3" />
                )}
                {savesPath && (
                  <path d={savesPath} fill="none" stroke="#E0A030" strokeWidth="1.5" strokeDasharray="4 3" />
                )}
                {commentsPath && (
                  <path d={commentsPath} fill="none" stroke="#3D82A2" strokeWidth="1.5" strokeDasharray="4 3" />
                )}
                {likesPath && (
                  <path d={likesPath} fill="none" stroke="#C4552D" strokeWidth="1.75" strokeDasharray="4 3" />
                )}
              </>
            )}

            {/* Bottom Micro-Batch Bars */}
            {plan.rows.map((r) => {
              const bx = getX(r.minuteOffset) - 2;
              const barHeight = Math.max(2, (r.views / peakViewBatch) * 32);
              const by = baselineY - barHeight;
              const isSelected = selectedRowIndex === r.index;
              const isHovered = hoveredRowIndex === r.index;
              const matchesFilter = isRowMatchingFilter(r);

              return (
                <rect
                  key={`bar-${r.index}`}
                  x={bx}
                  y={by}
                  width="4"
                  height={barHeight}
                  rx="1.5"
                  fill={
                    isSelected
                      ? "#111413"
                      : isHovered
                      ? "#2F6B3A"
                      : "rgba(47, 107, 58, 0.28)"
                  }
                  opacity={matchesFilter ? 1 : 0.25}
                  className="transition-colors cursor-pointer"
                  onClick={() => setSelectedRowIndex(r.index)}
                  onMouseEnter={() => setHoveredRowIndex(r.index)}
                />
              );
            })}

            {/* Batch Data Points */}
            {plan.rows.map((r) => {
              const cx = getX(r.minuteOffset);
              const cy = getYViews(r.cumulativeViews);
              const isSelected = selectedRowIndex === r.index;
              const isHovered = hoveredRowIndex === r.index;
              const matchesFilter = isRowMatchingFilter(r);

              let radius = 3;
              let fill = "#2F6B3A";
              let stroke = "#FFFFFF";
              let strokeWidth = 1.5;

              if (isSelected) {
                radius = 6;
                fill = "#D4F04F";
                stroke = "#111413";
                strokeWidth = 2.5;
              } else if (isHovered) {
                radius = 5;
                fill = "#2F6B3A";
                stroke = "#111413";
                strokeWidth = 2;
              }

              return (
                <circle
                  key={`pt-${r.index}`}
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  opacity={matchesFilter ? 1 : 0.25}
                  className="cursor-pointer"
                  onClick={() => setSelectedRowIndex(r.index)}
                  onMouseEnter={() => setHoveredRowIndex(r.index)}
                />
              );
            })}

            {/* Time Axis Labels */}
            {timeLabels.map((lbl, idx) => (
              <text
                key={`time-${idx}`}
                x={lbl.x}
                y={baselineY + 18}
                textAnchor="middle"
                className="fill-[#5B625F] text-[9.5px] font-semibold font-sans"
              >
                {lbl.text}
              </text>
            ))}

            {/* Hover / Selected Tooltip */}
            {activeRow && (
              <g>
                <line
                  x1={getX(activeRow.minuteOffset)}
                  y1={padTop}
                  x2={getX(activeRow.minuteOffset)}
                  y2={baselineY}
                  stroke="#111413"
                  strokeWidth="1.2"
                  strokeDasharray="2 2"
                  opacity="0.65"
                />

                <g
                  transform={`translate(${
                    getX(activeRow.minuteOffset) > SVG_WIDTH - 200
                      ? getX(activeRow.minuteOffset) - 185
                      : getX(activeRow.minuteOffset) + 12
                  }, ${Math.max(
                    padTop + 5,
                    Math.min(baselineY - 145, getYViews(activeRow.cumulativeViews) - 60)
                  )})`}
                  filter="url(#tooltipShadow)"
                >
                  <rect
                    width="175"
                    height={plan.totals.comments > 0 ? 138 : 122}
                    rx="12"
                    fill="#FFFFFF"
                    stroke="#E4E0D3"
                    strokeWidth="1.2"
                  />
                  <text x="12" y="18" className="fill-[#111413] text-[10.5px] font-bold font-sans">
                    Batch #{activeRow.index + 1} • {activeRow.clockTime} BD
                  </text>
                  <line x1="12" y1="25" x2="163" y2="25" stroke="#E4E0D3" strokeWidth="1" />

                  <circle cx="16" cy="38" r="3" fill="#2F6B3A" />
                  <text x="24" y="41" className="fill-[#5B625F] text-[10px] font-medium font-sans">Views</text>
                  <text x="163" y="41" textAnchor="end" className="fill-[#2F6B3A] text-[10px] font-bold font-sans">
                    +{activeRow.views.toLocaleString()} ({activeRow.cumulativeViews.toLocaleString()})
                  </text>

                  <circle cx="16" cy="56" r="3" fill="#C4552D" />
                  <text x="24" y="59" className="fill-[#5B625F] text-[10px] font-medium font-sans">Likes</text>
                  <text x="163" y="59" textAnchor="end" className={`text-[10px] font-bold font-sans ${activeRow.likes > 0 ? "fill-[#C4552D]" : "fill-[#5B625F]/40"}`}>
                    {activeRow.likes > 0 ? `+${activeRow.likes} (${activeRow.cumulativeLikes})` : "—"}
                  </text>

                  <circle cx="16" cy="74" r="3" fill="#E0A030" />
                  <text x="24" y="77" className="fill-[#5B625F] text-[10px] font-medium font-sans">Saves</text>
                  <text x="163" y="77" textAnchor="end" className={`text-[10px] font-bold font-sans ${activeRow.saves > 0 ? "fill-[#E0A030]" : "fill-[#5B625F]/40"}`}>
                    {activeRow.saves > 0 ? `+${activeRow.saves} (${activeRow.cumulativeSaves})` : "—"}
                  </text>

                  <circle cx="16" cy="92" r="3" fill="#2A9D8F" />
                  <text x="24" y="95" className="fill-[#5B625F] text-[10px] font-medium font-sans">Reposts</text>
                  <text x="163" y="95" textAnchor="end" className={`text-[10px] font-bold font-sans ${activeRow.reposts > 0 ? "fill-[#2A9D8F]" : "fill-[#5B625F]/40"}`}>
                    {activeRow.reposts > 0 ? `+${activeRow.reposts} (${activeRow.cumulativeReposts})` : "—"}
                  </text>

                  <circle cx="16" cy="110" r="3" fill="#7C5CBF" />
                  <text x="24" y="113" className="fill-[#5B625F] text-[10px] font-medium font-sans">Shares</text>
                  <text x="163" y="113" textAnchor="end" className={`text-[10px] font-bold font-sans ${activeRow.shares > 0 ? "fill-[#7C5CBF]" : "fill-[#5B625F]/40"}`}>
                    {activeRow.shares > 0 ? `+${activeRow.shares} (${activeRow.cumulativeShares})` : "—"}
                  </text>

                  {plan.totals.comments > 0 && (
                    <>
                      <circle cx="16" cy="126" r="3" fill="#3D82A2" />
                      <text x="24" y="129" className="fill-[#5B625F] text-[9.5px] font-medium font-sans">Comments</text>
                      <text x="163" y="129" textAnchor="end" className={`text-[9.5px] font-bold font-sans ${activeRow.comments > 0 ? "fill-[#3D82A2]" : "fill-[#5B625F]/40"}`}>
                        {activeRow.comments > 0 ? `+${activeRow.comments} (${activeRow.cumulativeComments})` : "—"}
                      </text>
                    </>
                  )}
                </g>
              </g>
            )}
          </svg>
        </div>
      </div>

      {/* 4. COLLAPSIBLE BATCH TABLE & CSV EXPORT */}
      <div className="flex items-center justify-between pt-0.5">
        <button
          type="button"
          onClick={() => setShowScheduleModal(!showScheduleModal)}
          className="px-3 py-1.5 rounded-xl bg-[#FAF9F5] hover:bg-[#F3F1EA] border border-[#E4E0D3] text-xs font-semibold text-[#111413] flex items-center gap-2 transition-colors cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5 text-[#5E8C1F]" />
          <span>Inspect Schedule ({plan.rows.length} batches)</span>
          {showScheduleModal ? (
            <ChevronUp className="w-3.5 h-3.5 text-[#5B625F]" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-[#5B625F]" />
          )}
        </button>

        <button
          type="button"
          onClick={handleDownloadCsv}
          className="px-3 py-1.5 rounded-xl bg-[#FAF9F5] hover:bg-[#F3F1EA] border border-[#E4E0D3] text-xs font-semibold text-[#5B625F] hover:text-[#111413] flex items-center gap-1.5 transition-colors cursor-pointer"
          title="Export delivery schedule CSV"
        >
          <Download className="w-3.5 h-3.5" />
          <span>CSV</span>
        </button>
      </div>

      {showScheduleModal && (
        <div className="p-3.5 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3] space-y-3 animate-fadeIn font-sans">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold text-[#5B625F] mr-1 flex items-center gap-1">
              <Filter className="w-3 h-3" /> Filter:
            </span>
            {(
              [
                ["ALL", `All (${countsByFilter.all})`],
                ["VIEWS_ONLY", `Views only (${countsByFilter.viewsOnly})`],
                ["LIKES", `Likes (${countsByFilter.likes})`],
                ["SAVES", `Saves (${countsByFilter.saves})`],
                ["REPOSTS", `Reposts (${countsByFilter.reposts})`],
                ["SHARES", `Shares (${countsByFilter.shares})`],
                ...(plan.totals.comments > 0
                  ? [["COMMENTS", `Comments (${countsByFilter.comments})`] as const]
                  : []),
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterType(key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  filterType === key
                    ? "bg-[#111413] text-[#D4F04F]"
                    : "bg-white text-[#5B625F] border border-[#E4E0D3] hover:text-[#111413]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="max-h-64 overflow-y-auto rounded-xl border border-[#E4E0D3] bg-white">
            <table className="w-full text-left text-xs font-sans border-collapse">
              <thead className="bg-[#F3F1EA] text-[#5B625F] sticky top-0 z-10 border-b border-[#E4E0D3] text-[10.5px] uppercase tracking-wider font-bold">
                <tr>
                  <th className="py-2 px-3 w-12 text-center">#</th>
                  <th className="py-2 px-3">Offset</th>
                  <th className="py-2 px-3">Time (BD)</th>
                  <th className="py-2 px-3 text-right">Views</th>
                  <th className="py-2 px-3 text-right">Likes</th>
                  <th className="py-2 px-3 text-right">Saves</th>
                  <th className="py-2 px-3 text-right">Reposts</th>
                  <th className="py-2 px-3 text-right">Shares</th>
                  <th className="py-2 px-3 text-right">Comments</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E0D3]/60 tabular-nums">
                {filteredRows.map((r) => {
                  const isSelected = selectedRowIndex === r.index;
                  const isHovered = hoveredRowIndex === r.index;

                  return (
                    <tr
                      key={`row-${r.index}`}
                      onClick={() => setSelectedRowIndex(r.index)}
                      onMouseEnter={() => setHoveredRowIndex(r.index)}
                      onMouseLeave={() => setHoveredRowIndex(null)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-[#D4F04F]/20 font-semibold border-l-4 border-l-[#111413]"
                          : isHovered
                          ? "bg-[#F3F1EA]"
                          : "hover:bg-[#FAF9F5]"
                      }`}
                    >
                      <td className="py-2 px-3 text-center font-mono text-[11px] text-[#5B625F]">
                        {r.index + 1}
                      </td>
                      <td className="py-2 px-3 font-medium text-[#111413]">
                        +{r.minuteOffset}m
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px] text-[#5B625F]">
                        {r.clockTime}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-[#2F6B3A]">
                        {r.views.toLocaleString()}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {r.likes > 0 ? <span className="text-[#C4552D] font-semibold">{r.likes}</span> : <span className="text-[#5B625F]/40">—</span>}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {r.saves > 0 ? <span className="text-[#E0A030] font-semibold">{r.saves}</span> : <span className="text-[#5B625F]/40">—</span>}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {r.reposts > 0 ? <span className="text-[#2A9D8F] font-semibold">{r.reposts}</span> : <span className="text-[#5B625F]/40">—</span>}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {r.shares > 0 ? <span className="text-[#7C5CBF] font-semibold">{r.shares}</span> : <span className="text-[#5B625F]/40">—</span>}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {r.comments > 0 ? <span className="text-[#3D82A2] font-semibold">{r.comments}</span> : <span className="text-[#5B625F]/40">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#5B625F]">
            <span>Click any batch row to highlight it on the curve.</span>
            <span className="font-mono font-semibold">
              {filteredRows.length} / {plan.rows.length} shown
            </span>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
