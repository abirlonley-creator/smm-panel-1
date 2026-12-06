"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, Clock, Flag, Layers, List } from "lucide-react";

interface MetricRunItem {
  minuteOffset: number;
  qty: number;
  cum: number;
}

interface MetricScheduleCardProps {
  title: string;
  icon?: React.ReactNode;
  badge?: string;
  quantity: number;
  enabled: boolean;
  onToggle?: () => void;
  toggleDisabled?: boolean;
  editableValue?: string;
  onEditableChange?: (val: string) => void;
  onEditableBlur?: () => void;
  runs: MetricRunItem[];
  startTime: Date;
  minLabel?: string;
  accentClass?: string;
  children?: React.ReactNode;
}

function formatRunDateTime(start: Date, minuteOffset: number): string {
  const dt = new Date(start.getTime() + minuteOffset * 60 * 1000);
  return dt.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function formatFinishParts(start: Date, minuteOffset: number): { date: string; time: string } {
  const dt = new Date(start.getTime() + minuteOffset * 60 * 1000);
  return {
    date: dt.toLocaleString("en-US", { month: "short", day: "numeric" }),
    time: dt.toLocaleString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }),
  };
}

export function MetricScheduleCard({
  title,
  icon,
  badge,
  quantity,
  enabled,
  onToggle,
  toggleDisabled,
  editableValue,
  onEditableChange,
  onEditableBlur,
  runs,
  startTime,
  minLabel,
  accentClass,
  children,
}: MetricScheduleCardProps) {
  const [open, setOpen] = useState(false);

  const stats = useMemo(() => {
    if (!runs || runs.length === 0) {
      return { count: 0, avgInterval: "—", finish: { date: "—", time: "" } };
    }
    const firstMin = runs[0].minuteOffset;
    const lastMin = runs[runs.length - 1].minuteOffset;
    const span = Math.max(0, lastMin - firstMin);
    const avgMin = runs.length > 1 ? Math.round(span / (runs.length - 1)) : 0;
    const avgInterval =
      avgMin <= 0
        ? "Instant"
        : avgMin >= 60
          ? `~${Math.round(avgMin / 60)}h`
          : `~${avgMin}m`;
    return {
      count: runs.length,
      avgInterval,
      finish: formatFinishParts(startTime, lastMin),
    };
  }, [runs, startTime]);

  return (
    <div
      className={`rounded-2xl border overflow-hidden transition-all duration-150 ${
        enabled
          ? "bg-white/80 backdrop-blur-md border-white/70 ring-1 ring-[#111413]/[0.06] hover:ring-[#111413]/20 shadow-[0_8px_24px_-12px_rgba(17,20,19,0.10),inset_0_1px_0_rgba(255,255,255,0.85)]"
          : "bg-[#FAF9F5]/55 backdrop-blur-sm border-[#E4E0D3]/70 opacity-75"
      }`}
    >
      {/* Top Row: Icon + Title + Quantity + Switch */}
      <div className="px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && (
            <div
              className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 transition-colors duration-150 ${
                enabled
                  ? accentClass || "bg-[#FAF9F5] border-[#E4E0D3] text-[#111413]"
                  : "bg-[#F3F1EA] border-[#E4E0D3] text-[#5B625F]"
              }`}
            >
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[#111413]">{title}</span>
              {badge && (
                <span className="px-2 py-0.5 rounded-full bg-[#111413] text-[#D4F04F] text-[10px] font-bold uppercase tracking-wide">
                  {badge}
                </span>
              )}
            </div>
            {minLabel && (
              <div className="text-[11px] text-[#5B625F]">{minLabel}</div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {onEditableChange !== undefined ? (
            <input
              type="text"
              inputMode="numeric"
              value={editableValue ?? String(quantity)}
              onChange={(e) => onEditableChange(e.target.value)}
              onBlur={onEditableBlur}
              className="w-28 px-3 py-1.5 rounded-xl border border-[#E4E0D3] bg-[#FAF9F5] text-right text-sm font-extrabold text-[#111413] tabular-nums outline-none focus:border-[#111413] focus:bg-white"
            />
          ) : (
            <div className="px-3 py-1.5 rounded-xl border border-[#E4E0D3] bg-[#FAF9F5] text-sm font-extrabold text-[#111413] tabular-nums min-w-[64px] text-center">
              {enabled ? quantity.toLocaleString() : "0"}
            </div>
          )}

          {onToggle && (
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              disabled={toggleDisabled}
              onClick={onToggle}
              className={`w-11 h-6 rounded-full transition-colors duration-150 p-0.5 cursor-pointer disabled:opacity-40 flex items-center ${
                enabled ? "bg-[#111413] justify-end" : "bg-[#E4E0D3] justify-start"
              }`}
            >
              <motion.div
                layout
                transition={{ type: "spring", stiffness: 520, damping: 32 }}
                className={`w-5 h-5 rounded-full shadow-xs ${
                  enabled ? "bg-[#D4F04F]" : "bg-white"
                }`}
              />
            </button>
          )}
        </div>
      </div>

      {/* Extra inline content (e.g. Custom Comments textarea) */}
      {enabled && children && (
        <div className="px-4 pb-3">{children}</div>
      )}

      {/* Collapsible Schedule Preview Bar */}
      {enabled && stats.count > 0 && (
        <div className="border-t border-[#E4E0D3]/70 bg-[#FAF9F5]/75 backdrop-blur-sm">
          <button
            type="button"
            onClick={() => setOpen(!open)}
            className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-[#111413] hover:bg-[#F3F0E6] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111413]">
                <List className="w-3.5 h-3.5 text-[#5B625F]" />
                {stats.count} {stats.count === 1 ? "Run" : "Runs"}
              </span>
              <span className="inline-flex items-center gap-1 text-[#5B625F]">
                <Clock className="w-3 h-3" />
                {stats.avgInterval}
              </span>
              <span className="inline-flex items-center gap-1 text-[#5B625F] hidden sm:inline-flex">
                <Flag className="w-3 h-3" />
                {stats.finish.date} {stats.finish.time}
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[#5B625F] transition-transform duration-200 ${
                open ? "rotate-180 text-[#111413]" : ""
              }`}
            />
          </button>

          <AnimatePresence initial={false}>
            {open && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                className="px-4 pb-4 pt-2 space-y-3 border-t border-[#E4E0D3]/70"
              >
              {/* 3-box summary */}
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-white border border-[#E4E0D3] text-center">
                  <Layers className="w-3.5 h-3.5 text-[#5B625F] mx-auto mb-1" />
                  <div className="text-sm font-extrabold text-[#111413] tabular-nums">
                    {stats.count}
                  </div>
                  <div className="text-[10px] text-[#5B625F] font-medium">Runs</div>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-[#E4E0D3] text-center">
                  <Clock className="w-3.5 h-3.5 text-[#5B625F] mx-auto mb-1" />
                  <div className="text-sm font-extrabold text-[#111413] tabular-nums">
                    {stats.avgInterval}
                  </div>
                  <div className="text-[10px] text-[#5B625F] font-medium">Interval</div>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-[#E4E0D3] text-center">
                  <Flag className="w-3.5 h-3.5 text-[#5B625F] mx-auto mb-1" />
                  <div className="text-xs font-extrabold text-[#111413] tabular-nums leading-tight">
                    {stats.finish.date}
                    <div className="text-[10px] font-bold">{stats.finish.time}</div>
                  </div>
                  <div className="text-[10px] text-[#5B625F] font-medium">Finish</div>
                </div>
              </div>

              {/* Scrollable numbered runs list */}
              <div className="max-h-56 overflow-y-auto divide-y divide-[#E4E0D3]/60 rounded-xl bg-white border border-[#E4E0D3] px-3">
                {runs.map((r, idx) => (
                  <div
                    key={idx}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-[#111413] text-white text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      <span className="font-medium text-[#111413] truncate">
                        {formatRunDateTime(startTime, r.minuteOffset)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0 tabular-nums font-bold">
                      <span className="text-[#111413]">+{r.qty.toLocaleString()}</span>
                      <span className="text-[#5B625F] font-semibold border-l border-[#E4E0D3] pl-2.5">
                        ={r.cum.toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
