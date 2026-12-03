"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Percent, Save, Search, RefreshCw } from "lucide-react";
import { toast } from "sonner";

interface AdminDashboardService {
  id: string;
  externalId: string;
  name: string;
  platform: string;
  category: string;
  rawRatePer1000: number;
  currency: string;
  userRatePer1000Inr: number;
  providerName: string;
  enabledForUsers: boolean;
}

interface DashboardConfigState {
  enabledServiceIds: string[];
  profitPercent: number;
  eurToInrRate: number;
  usdToInrRate: number;
  gbpToInrRate: number;
}

export function DashboardServicesTab() {
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedProviderId, setSelectedProviderId] = useState("");
  const [providers, setProviders] = useState<Array<{ id: string; name: string; currency: string }>>([]);
  const [services, setServices] = useState<AdminDashboardService[]>([]);
  const [config, setConfig] = useState<DashboardConfigState>({
    enabledServiceIds: [],
    profitPercent: 25,
    eurToInrRate: 90,
    usdToInrRate: 85,
    gbpToInrRate: 108,
  });

  async function loadConfig(opts?: { searchQuery?: string; providerId?: string; keepConfig?: boolean }) {
    const isFilterCall = Boolean(opts?.keepConfig);
    if (isFilterCall) setSearching(true);
    else setLoading(true);
    try {
      const params = new URLSearchParams();
      if (opts?.searchQuery?.trim()) params.set("search", opts.searchQuery.trim());
      if (opts?.providerId) params.set("providerId", opts.providerId);
      const qs = params.toString();
      const res = await fetch(`/api/admin/dashboard-config${qs ? `?${qs}` : ""}`);
      const data = await res.json();
      if (data.success) {
        if (!opts?.keepConfig) {
          setConfig(data.config);
        }
        setServices(data.services || []);
        if (Array.isArray(data.providers)) setProviders(data.providers);
      } else {
        toast.error(data.error || "Failed to load dashboard config");
      }
    } catch {
      toast.error("Failed to load dashboard config");
    } finally {
      setLoading(false);
      setSearching(false);
    }
  }

  useEffect(() => {
    loadConfig();
  }, []);

  useEffect(() => {
    if (loading) return;
    const t = setTimeout(() => {
      loadConfig({ searchQuery: search, providerId: selectedProviderId, keepConfig: true });
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, selectedProviderId]);

  function toggleService(id: string) {
    setConfig((prev) => {
      const exists = prev.enabledServiceIds.includes(id);
      return {
        ...prev,
        enabledServiceIds: exists
          ? prev.enabledServiceIds.filter((x) => x !== id)
          : [...prev.enabledServiceIds, id],
      };
    });
  }

  function previewUserInr(rawRate: number, currency: string): number {
    const code = (currency || "INR").trim().toUpperCase();
    let inr = rawRate;
    if (code === "EUR") inr = rawRate * (config.eurToInrRate || 90);
    else if (code === "USD") inr = rawRate * (config.usdToInrRate || 85);
    else if (code === "GBP") inr = rawRate * (config.gbpToInrRate || 108);
    return Number((inr * (1 + Math.max(0, config.profitPercent || 0) / 100)).toFixed(2));
  }

  async function handleSave() {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/dashboard-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (data.success) {
        setConfig(data.config);
        toast.success("User Dashboard services & profit saved");
      } else {
        toast.error(data.error || "Failed to save");
      }
    } catch {
      toast.error("Failed to save");
    } finally {
      setSaving(false);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return services;
    return services.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.platform.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.externalId.toLowerCase().includes(q) ||
        s.providerName.toLowerCase().includes(q)
    );
  }, [services, search]);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-[#E4E0D3] p-8 flex items-center justify-center gap-2 text-sm text-[#5B625F]">
        <Loader2 className="w-4 h-4 animate-spin" />
        Loading Dashboard Services & Profit Settings...
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-[#E4E0D3] p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#111413]">User Dashboard Services & Profit</h2>
          <p className="text-xs text-[#5B625F] mt-0.5">
            Select which services users can order on the Dashboard, convert EUR/USD to INR, and set your profit %.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadConfig({ searchQuery: search, providerId: selectedProviderId })}
            className="px-3 py-2 rounded-xl border border-[#E4E0D3] text-xs font-semibold text-[#5B625F] hover:text-[#111413] flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[#111413] text-white text-xs font-semibold hover:bg-[#2A2F2D] disabled:opacity-50 flex items-center gap-1.5"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5 text-[#D4F04F]" />}
            Save Changes
          </button>
        </div>
      </div>

      {/* Profit & Currency Conversion Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-[#FAF9F5] border border-[#E4E0D3]">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5B625F] mb-1.5">
            Admin Profit (%)
          </label>
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <input
                type="number"
                min={0}
                step={1}
                value={config.profitPercent}
                onChange={(e) => setConfig((c) => ({ ...c, profitPercent: Math.max(0, Number(e.target.value) || 0) }))}
                className="w-full px-3 py-2 rounded-lg border border-[#E4E0D3] bg-white text-sm font-semibold text-[#111413] pr-7"
              />
              <Percent className="w-3.5 h-3.5 text-[#5B625F] absolute right-2.5 top-1/2 -translate-y-1/2" />
            </div>
            {[25, 50].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => setConfig((c) => ({ ...c, profitPercent: pct }))}
                className={`px-2.5 py-2 rounded-lg text-xs font-bold border transition-colors ${
                  config.profitPercent === pct
                    ? "bg-[#111413] text-[#D4F04F] border-[#111413]"
                    : "bg-white text-[#5B625F] border-[#E4E0D3] hover:text-[#111413]"
                }`}
              >
                {pct}%
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5B625F] mb-1.5">
            1 EUR = INR (₹)
          </label>
          <input
            type="number"
            min={1}
            step={0.5}
            value={config.eurToInrRate}
            onChange={(e) => setConfig((c) => ({ ...c, eurToInrRate: Math.max(1, Number(e.target.value) || 90) }))}
            className="w-full px-3 py-2 rounded-lg border border-[#E4E0D3] bg-white text-sm font-semibold text-[#111413]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5B625F] mb-1.5">
            1 USD = INR (₹)
          </label>
          <input
            type="number"
            min={1}
            step={0.5}
            value={config.usdToInrRate}
            onChange={(e) => setConfig((c) => ({ ...c, usdToInrRate: Math.max(1, Number(e.target.value) || 85) }))}
            className="w-full px-3 py-2 rounded-lg border border-[#E4E0D3] bg-white text-sm font-semibold text-[#111413]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5B625F] mb-1.5">
            Enabled Services
          </label>
          <div className="px-3 py-2 rounded-lg border border-[#E4E0D3] bg-white text-sm font-bold text-[#111413]">
            {config.enabledServiceIds.length} selected
          </div>
        </div>
      </div>

      {/* Search & Provider Filter */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#5B625F] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Service ID, name, or platform across all providers..."
            className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-[#E4E0D3] bg-[#FAF9F5] text-sm text-[#111413] placeholder:text-[#5B625F]"
          />
          {searching && (
            <Loader2 className="w-4 h-4 animate-spin text-[#5B625F] absolute right-3 top-1/2 -translate-y-1/2" />
          )}
        </div>
        <select
          value={selectedProviderId}
          onChange={(e) => setSelectedProviderId(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-[#E4E0D3] bg-[#FAF9F5] text-xs font-semibold text-[#111413] sm:w-52"
        >
          <option value="">All Providers ({providers.length})</option>
          {providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.currency})
            </option>
          ))}
        </select>
      </div>

      {/* Services List */}
      <div className="max-h-[420px] overflow-y-auto border border-[#E4E0D3] rounded-xl divide-y divide-[#E4E0D3]">
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#5B625F]">No matching services found.</div>
        ) : (
          filtered.map((s) => {
            const isSelected = config.enabledServiceIds.includes(s.id);
            const userPrice = previewUserInr(s.rawRatePer1000, s.currency);
            return (
              <div
                key={s.id}
                onClick={() => toggleService(s.id)}
                className={`p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                  isSelected ? "bg-[#F4F7E6]" : "hover:bg-[#FAF9F5]"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                      isSelected ? "bg-[#111413] border-[#111413] text-[#D4F04F]" : "border-[#D5D0C3] bg-white"
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#111413] truncate">
                      [{s.externalId}] {s.name}
                    </div>
                    <div className="text-[11px] text-[#5B625F] truncate">
                      {s.platform} • {s.category} • {s.providerName}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-[11px] text-[#5B625F] tabular-nums">
                    Provider: {s.rawRatePer1000} {s.currency}/1k
                  </div>
                  <div className="text-xs font-bold text-[#111413] tabular-nums">
                    User: ₹{userPrice}/1k
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

