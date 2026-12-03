"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  ShieldCheck,
  XCircle,
  RefreshCw,
} from "lucide-react";

interface NetworkOption {
  coin: "USDT" | "USDC";
  networkKey: string;
  networkCode: string;
  displayName: string;
  txidFormat: "EVM" | "TRON" | "SOLANA";
  minUsd: number;
  maxUsd: number;
  confirmationsNote: string;
  hasMemo: boolean;
  enabled: boolean;
}

const COIN_LOGOS: Record<"USDT" | "USDC", string> = {
  USDT: "/payment-logos/tether.svg",
  USDC: "/payment-logos/usdw.svg",
};

const NETWORK_LOGOS: Record<string, string> = {
  TRC20: "/payment-logos/tron.svg",
  TRX: "/payment-logos/tron.svg",
  BEP20: "/payment-logos/binance-coin-bnb-.svg",
  BSC: "/payment-logos/binance-coin-bnb-.svg",
  SOL: "/payment-logos/solana.svg",
  SOLANA: "/payment-logos/solana.svg",
  POLYGON: "/payment-logos/polygon-2.svg",
  MATIC: "/payment-logos/polygon-2.svg",
  POL: "/payment-logos/polygon-2.svg",
  ARBITRUM: "/payment-logos/arbitrum-one.svg",
  ARB: "/payment-logos/arbitrum-one.svg",
};

function NetworkLogo({ networkKey, alt }: { networkKey: string; alt: string }) {
  const src = NETWORK_LOGOS[networkKey.toUpperCase()];
  if (src) {
    return <img src={src} alt={alt} className="w-5 h-5 object-contain" />;
  }
  // Fallback Ethereum diamond for ERC20 / ETH
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-label={alt}>
      <path d="M12 2L5.5 12.2L12 16L18.5 12.2L12 2Z" fill="#627EEA" />
      <path d="M12 17.3L5.5 13.5L12 22L18.5 13.5L12 17.3Z" fill="#8C9EFF" />
    </svg>
  );
}

interface CryptoInvoiceView {
  id: string;
  coin: "USDT" | "USDC";
  network: string;
  networkDisplayName: string;
  txidFormat: "EVM" | "TRON" | "SOLANA";
  confirmationsNote: string;
  baseAmount: string;
  payAmount: string;
  usdToInrRate: string;
  creditInr: number;
  address: string;
  memo: string | null;
  txid: string | null;
  confirmations: number;
  status: "awaiting_payment" | "confirming" | "paid" | "expired" | "rejected" | "review" | "cancelled";
  lastError: string | null;
  createdAt: string;
  expiresAt: string;
  paidAt: string | null;
  serverTime: string;
}

const PRESET_USD = [10, 25, 50, 100, 250];

function validateTxidLive(raw: string, format: "EVM" | "TRON" | "SOLANA"): { valid: boolean; hint?: string } {
  const t = raw.trim();
  if (!t) return { valid: false };
  if (/^off-chain\s+transfer\s+\d{5,30}$/i.test(t)) return { valid: true };
  if (format === "EVM") {
    return /^0x[0-9a-fA-F]{64}$/.test(t)
      ? { valid: true }
      : { valid: false, hint: "EVM TxID must start with 0x + 64 hex characters." };
  }
  if (format === "TRON") {
    return /^[0-9a-fA-F]{64}$/.test(t)
      ? { valid: true }
      : { valid: false, hint: "TRON TxID must be 64 hex characters." };
  }
  return /^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(t)
    ? { valid: true }
    : { valid: false, hint: "Solana TxID must be 80–90 base58 characters." };
}

export default function CryptoCheckoutPage() {
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [networks, setNetworks] = useState<NetworkOption[]>([]);
  const [usdToInrRate, setUsdToInrRate] = useState<number>(90);

  // Step 1: Choose
  const [coin, setCoin] = useState<"USDT" | "USDC">("USDT");
  const [selectedNetworkCode, setSelectedNetworkCode] = useState<string>("");
  const [amountUsdStr, setAmountUsdStr] = useState<string>("25");
  const [creating, setCreating] = useState(false);

  // Active Invoice (Step 2 & 3)
  const [invoice, setInvoice] = useState<CryptoInvoiceView | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [remainingSec, setRemainingSec] = useState<number>(3600);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [txidInput, setTxidInput] = useState<string>("");
  const [submittingTxid, setSubmittingTxid] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  async function loadConfigAndMaybeResume() {
    setLoadingConfig(true);
    try {
      const cfgRes = await fetch("/api/crypto/config", { cache: "no-store" });
      const cfgData = await cfgRes.json();
      if (cfgData.success && cfgData.config) {
        setNetworks(cfgData.config.networks || []);
        setUsdToInrRate(cfgData.config.usdToInrRate || 90);
        const firstEnabled = (cfgData.config.networks || []).find(
          (n: NetworkOption) => n.coin === "USDT" && n.enabled
        );
        if (firstEnabled) setSelectedNetworkCode(firstEnabled.networkCode);
      }

      if (typeof window !== "undefined") {
        const qs = new URLSearchParams(window.location.search);
        const amtParam = qs.get("amountUsd");
        if (amtParam && Number(amtParam) > 0) {
          setAmountUsdStr(amtParam);
        }
        const invId = qs.get("invoiceId");
        if (invId) {
          const r = await fetch(`/api/crypto/invoices/${encodeURIComponent(invId)}`, {
            cache: "no-store",
          });
          const d = await r.json();
          if (d.success && d.invoice) {
            applyInvoiceResponse(d.invoice, d.walletBalance);
          }
        }
      }
    } catch {
      toast.error("Failed to load crypto payment options.");
    } finally {
      setLoadingConfig(false);
    }
  }

  function applyInvoiceResponse(inv: CryptoInvoiceView, bal?: number) {
    setInvoice(inv);
    if (typeof bal === "number") setWalletBalance(bal);
    if (inv.serverTime) {
      setClockOffsetMs(new Date(inv.serverTime).getTime() - Date.now());
    }
  }

  useEffect(() => {
    loadConfigAndMaybeResume();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const coinNetworks = useMemo(
    () => networks.filter((n) => n.coin === coin),
    [networks, coin]
  );

  const activeNet = useMemo(
    () =>
      coinNetworks.find((n) => n.networkCode === selectedNetworkCode) ||
      coinNetworks.find((n) => n.enabled) ||
      coinNetworks[0] ||
      null,
    [coinNetworks, selectedNetworkCode]
  );

  useEffect(() => {
    if (activeNet && activeNet.networkCode !== selectedNetworkCode) {
      setSelectedNetworkCode(activeNet.networkCode);
    }
  }, [activeNet, selectedNetworkCode]);

  // Generate QR code when invoice address changes
  useEffect(() => {
    if (!invoice?.address) {
      setQrDataUrl("");
      return;
    }
    QRCode.toDataURL(invoice.address, {
      width: 196,
      margin: 1,
      color: { dark: "#111413", light: "#FFFFFF" },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [invoice?.address]);

  // Server-synced 60:00 countdown
  useEffect(() => {
    if (!invoice || invoice.status !== "awaiting_payment") return;
    const tick = () => {
      const serverNow = Date.now() + clockOffsetMs;
      const diffSec = Math.max(0, Math.floor((new Date(invoice.expiresAt).getTime() - serverNow) / 1000));
      setRemainingSec(diffSec);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [invoice, clockOffsetMs]);

  // Poll GET /api/crypto/invoices/:id every 6s while awaiting_payment or confirming
  useEffect(() => {
    if (!invoice || !["awaiting_payment", "confirming"].includes(invoice.status)) return;
    const poll = setInterval(async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const res = await fetch(`/api/crypto/invoices/${invoice.id}`, { cache: "no-store" });
        const data = await res.json();
        if (data.success && data.invoice) {
          applyInvoiceResponse(data.invoice, data.walletBalance);
        }
      } catch {
        // ignore transient poll errors
      }
    }, 6000);
    return () => clearInterval(poll);
  }, [invoice?.id, invoice?.status]);

  async function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    if (!activeNet || !activeNet.enabled) return;
    setErrorMsg(null);
    setCreating(true);
    try {
      const res = await fetch("/api/crypto/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          coin,
          network: activeNet.networkCode,
          amountUsd: Number(amountUsdStr),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || "Could not create invoice.");
      } else {
        applyInvoiceResponse(data.invoice);
        setTxidInput("");
      }
    } catch {
      setErrorMsg("Network error while creating invoice.");
    } finally {
      setCreating(false);
    }
  }

  async function handleSubmitTxid(e: React.FormEvent) {
    e.preventDefault();
    if (!invoice) return;
    setErrorMsg(null);
    setSubmittingTxid(true);
    try {
      const res = await fetch(`/api/crypto/invoices/${invoice.id}/txid`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ txid: txidInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || "Verification failed.");
      } else {
        toast.success(data.message || "Payment submitted.");
      }
      // Refresh invoice state
      const invRes = await fetch(`/api/crypto/invoices/${invoice.id}`, { cache: "no-store" });
      const invData = await invRes.json();
      if (invData.success && invData.invoice) {
        applyInvoiceResponse(invData.invoice, invData.walletBalance);
      }
    } catch {
      setErrorMsg("Network error while verifying transaction.");
    } finally {
      setSubmittingTxid(false);
    }
  }

  async function handleCancelInvoice() {
    if (!invoice) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/crypto/invoices/${invoice.id}/cancel`, { method: "POST" });
      const data = await res.json();
      if (data.success) {
        toast.success("Invoice cancelled.");
        setInvoice(null);
        setErrorMsg(null);
      } else {
        toast.error(data.error || "Could not cancel invoice.");
      }
    } catch {
      toast.error("Failed to cancel invoice.");
    } finally {
      setCancelling(false);
    }
  }

  function copyValue(key: string, value: string) {
    navigator.clipboard.writeText(value).catch(() => {});
    setCopiedKey(key);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopiedKey(null), 1600);
  }

  const currentStep = !invoice
    ? 1
    : invoice.status === "awaiting_payment"
      ? 2
      : 3;

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const pct = Math.min(100, Math.max(0, (remainingSec / 3600) * 100));
  const circumference = 2 * Math.PI * 22;
  const dashOffset = circumference * (1 - pct / 100);

  const txCheck = invoice ? validateTxidLive(txidInput, invoice.txidFormat) : { valid: false };

  return (
    <div className="max-w-3xl mx-auto pt-2 pb-16 space-y-6 animate-fadeIn">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/wallet"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E4E0D3] text-xs font-semibold text-[#111413] hover:bg-[#FAF9F5]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Wallet</span>
        </Link>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5B625F]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#5E8C1F]" />
          Payments are verified automatically on-chain.
        </span>
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-3xl border border-[#E4E0D3] p-6 sm:p-8 shadow-sm space-y-6">
        {/* Header + 3-Step Indicator */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E4E0D3]">
          <div>
            <h1 className="text-xl font-bold text-[#111413] tracking-tight">
              Crypto Deposit (USDT / USDC)
            </h1>
            <p className="text-xs text-[#5B625F] mt-0.5">
              1 USDT = 1 USDC = ₹{usdToInrRate.toFixed(2)} INR • Instant automatic credit
            </p>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-bold">
            {[
              { n: 1, label: "Choose" },
              { n: 2, label: "Pay" },
              { n: 3, label: "Confirm" },
            ].map((s, idx) => (
              <React.Fragment key={s.n}>
                <div
                  className={`px-2.5 py-1 rounded-full flex items-center gap-1 ${
                    currentStep === s.n
                      ? "bg-[#111413] text-[#D4F04F]"
                      : currentStep > s.n
                        ? "bg-[#EAF0D7] text-[#5E8C1F]"
                        : "bg-[#FAF9F5] text-[#5B625F] border border-[#E4E0D3]"
                  }`}
                >
                  <span>{s.n}.</span>
                  <span>{s.label}</span>
                </div>
                {idx < 2 && <span className="text-[#E4E0D3]">→</span>}
              </React.Fragment>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-medium flex items-start gap-2.5">
            <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {loadingConfig ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#5B625F]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading live network status...</span>
          </div>
        ) : !invoice ? (
          /* STEP 1: CHOOSE COIN, NETWORK & AMOUNT */
          <form onSubmit={handleCreateInvoice} className="space-y-5">
            {/* Coin Toggle */}
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#5B625F]">
                1. Select Coin
              </label>
              <div className="grid grid-cols-2 gap-3">
                {(["USDT", "USDC"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCoin(c)}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                      coin === c
                        ? "bg-[#111413] border-[#111413] text-white"
                        : "bg-[#FAF9F5] border-[#E4E0D3] text-[#111413] hover:border-[#111413]/40"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <img
                        src={COIN_LOGOS[c]}
                        alt={c}
                        className="w-7 h-7 rounded-full bg-white p-0.5 shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold">{c}</span>
                          <span
                            className={`text-[11px] font-medium ${
                              coin === c ? "text-white/70" : "text-[#5B625F]"
                            }`}
                          >
                            {c === "USDT" ? "Tether USD" : "USD Coin"}
                          </span>
                        </div>
                      </div>
                    </div>
                    {coin === c && <Check className="w-4 h-4 text-[#D4F04F]" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Network Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#5B625F]">
                2. Select Network
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {coinNetworks.map((n) => {
                  const selected = activeNet?.networkCode === n.networkCode;
                  return (
                    <button
                      key={`${n.coin}-${n.networkKey}`}
                      type="button"
                      disabled={!n.enabled}
                      onClick={() => setSelectedNetworkCode(n.networkCode)}
                      className={`p-3 rounded-2xl border text-left transition-all flex items-center justify-between gap-2 ${
                        !n.enabled
                          ? "bg-gray-50 border-[#E4E0D3] opacity-50 cursor-not-allowed"
                          : selected
                            ? "bg-[#FAF9F5] border-2 border-[#111413] cursor-pointer"
                            : "bg-white border-[#E4E0D3] hover:border-[#111413]/40 cursor-pointer"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-[#FAF9F5] border border-[#E4E0D3] flex items-center justify-center shrink-0">
                          <NetworkLogo networkKey={n.networkKey} alt={n.displayName} />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-[#111413] flex items-center gap-1.5">
                            <span>{n.displayName}</span>
                            <span className="px-1.5 py-0.5 rounded bg-[#111413]/5 text-[10px] font-mono">
                              {n.networkCode}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#5B625F] mt-0.5">
                            {n.enabled
                              ? `$${n.minUsd}–$${n.maxUsd} • ${n.confirmationsNote}`
                              : "Unavailable"}
                          </div>
                        </div>
                      </div>
                      {selected && n.enabled && <Check className="w-4 h-4 text-[#111413] shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {activeNet && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs font-medium flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Send only <strong>{coin}</strong> on <strong>{activeNet.displayName}</strong> to this address. Other networks will be lost.
                  </span>
                </div>
              )}
            </div>

            {/* Amount USD */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-[#5B625F]">
                  3. Amount (USD)
                </label>
                <span className="text-xs font-bold text-[#111413]">
                  ≈ ₹{(Number(amountUsdStr || 0) * usdToInrRate).toFixed(2)} INR credit
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {PRESET_USD.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setAmountUsdStr(String(amt))}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      Number(amountUsdStr) === amt
                        ? "bg-[#111413] text-[#D4F04F] border-[#111413]"
                        : "bg-[#FAF9F5] text-[#111413] border-[#E4E0D3]"
                    }`}
                  >
                    ${amt}
                  </button>
                ))}
              </div>

              <input
                type="number"
                step="0.01"
                min={activeNet?.minUsd || 5}
                max={activeNet?.maxUsd || 5000}
                value={amountUsdStr}
                onChange={(e) => setAmountUsdStr(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl border border-[#E4E0D3] bg-[#FAF9F5] text-base font-extrabold text-[#111413] outline-none focus:border-[#111413] focus:bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={creating || !activeNet?.enabled}
              className="w-full py-3.5 rounded-2xl bg-[#111413] hover:bg-[#232826] text-[#D4F04F] text-sm font-bold transition-all disabled:opacity-40 cursor-pointer flex items-center justify-center gap-2"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>Continue to Payment</span>
            </button>
          </form>
        ) : invoice.status === "awaiting_payment" ? (
          /* STEP 2: PAY & SUBMIT TXID */
          <div className="space-y-5">
            {/* Circular Countdown + Exact Amount */}
            <div className="p-5 rounded-2xl bg-[#111413] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-white/60 font-semibold flex items-center gap-2">
                  <img
                    src={COIN_LOGOS[invoice.coin]}
                    alt={invoice.coin}
                    className="w-4 h-4 rounded-full bg-white"
                  />
                  <span>
                    Send Exact Amount ({invoice.coin} • {invoice.networkDisplayName})
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2.5">
                  <span className="text-2xl sm:text-3xl font-black font-mono text-[#D4F04F] tabular-nums">
                    {invoice.payAmount} {invoice.coin}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyValue("amount", invoice.payAmount)}
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                    title="Copy exact amount"
                  >
                    {copiedKey === "amount" ? <Check className="w-4 h-4 text-[#D4F04F]" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-amber-300 mt-1.5 font-medium">
                  Send EXACTLY this amount. If your exchange deducts a fee, add it on top.
                </p>
              </div>

              {/* Circular 60:00 Countdown */}
              <div className="flex items-center gap-3 shrink-0">
                <div className="relative w-14 h-14 flex items-center justify-center">
                  <svg className="w-14 h-14 -rotate-90" viewBox="0 0 52 52">
                    <circle cx="26" cy="26" r="22" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="4" />
                    <circle
                      cx="26"
                      cy="26"
                      r="22"
                      fill="none"
                      stroke="#D4F04F"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                    />
                  </svg>
                  <span className="absolute text-[11px] font-mono font-bold tabular-nums">
                    {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
                  </span>
                </div>
              </div>
            </div>

            {/* Address + QR Code */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center p-4 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3]">
              <div className="sm:col-span-8 space-y-3 min-w-0">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B625F]">
                    Deposit Address ({invoice.networkDisplayName})
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <code className="flex-1 p-2.5 rounded-xl bg-white border border-[#E4E0D3] text-xs font-mono font-bold text-[#111413] break-all">
                      {invoice.address}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyValue("address", invoice.address)}
                      className="px-3 py-2.5 rounded-xl bg-[#111413] text-[#D4F04F] text-xs font-bold shrink-0 cursor-pointer"
                    >
                      {copiedKey === "address" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {invoice.memo && (
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B625F]">
                      Memo / Tag (Required)
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <code className="flex-1 p-2.5 rounded-xl bg-white border border-[#E4E0D3] text-xs font-mono font-bold text-[#111413]">
                        {invoice.memo}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyValue("memo", invoice.memo!)}
                        className="px-3 py-2.5 rounded-xl bg-[#111413] text-[#D4F04F] text-xs font-bold shrink-0 cursor-pointer"
                      >
                        {copiedKey === "memo" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <div className="text-[11px] text-[#5B625F]">
                  Invoice ID (for support): <span className="font-mono font-semibold text-[#111413]">{invoice.id}</span>
                </div>
              </div>

              <div className="sm:col-span-4 flex flex-col items-center justify-center">
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt="Deposit Address QR"
                    className="w-36 h-36 rounded-2xl border border-[#E4E0D3] bg-white p-1.5"
                  />
                )}
              </div>
            </div>

            {/* TxID Submission */}
            <form onSubmit={handleSubmitTxid} className="space-y-3">
              <label className="block text-xs font-bold text-[#111413]">
                Paste Transaction ID (TxID / Hash)
              </label>
              <input
                type="text"
                value={txidInput}
                onChange={(e) => setTxidInput(e.target.value)}
                placeholder="Paste your TxID or Off-chain transfer ID..."
                className="w-full px-4 py-3 rounded-2xl border border-[#E4E0D3] bg-[#FAF9F5] text-xs font-mono font-semibold text-[#111413] outline-none focus:border-[#111413] focus:bg-white"
              />
              {txidInput.trim().length > 0 && !txCheck.valid && txCheck.hint && (
                <p className="text-[11px] text-rose-600 font-medium">{txCheck.hint}</p>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="submit"
                  disabled={submittingTxid || !txCheck.valid}
                  className="flex-1 py-3 rounded-2xl bg-[#111413] hover:bg-[#232826] text-[#D4F04F] text-xs font-bold transition-all disabled:opacity-40 cursor-pointer flex items-center justify-center gap-2"
                >
                  {submittingTxid ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  <span>Verify Payment</span>
                </button>
                <button
                  type="button"
                  onClick={handleCancelInvoice}
                  disabled={cancelling}
                  className="px-4 py-3 rounded-2xl border border-[#E4E0D3] bg-[#FAF9F5] hover:bg-rose-50 hover:text-rose-700 text-xs font-semibold text-[#5B625F] cursor-pointer"
                >
                  {cancelling ? "Cancelling..." : "Cancel"}
                </button>
              </div>
            </form>
          </div>
        ) : invoice.status === "confirming" ? (
          /* STATUS: CONFIRMING */
          <div className="py-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#FAF9F5] border border-[#E4E0D3] mx-auto flex items-center justify-center">
              <RefreshCw className="w-6 h-6 text-[#111413] animate-spin" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-[#111413]">Confirming on Network</h2>
              <p className="text-xs text-[#5B625F]">
                Confirmations: <strong>{invoice.confirmations}</strong> • You can close this page, we&apos;ll credit automatically.
              </p>
              <p className="text-[11px] font-mono text-[#5B625F]">Invoice: {invoice.id}</p>
            </div>
          </div>
        ) : invoice.status === "paid" ? (
          /* STATUS: SUCCESS */
          <div className="py-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#D4F04F] text-[#111413] mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-extrabold text-[#111413]">Deposit Credited!</h2>
              <p className="text-sm text-[#5B625F]">
                Credited <strong className="text-[#111413]">₹{invoice.creditInr.toFixed(2)}</strong> ({invoice.baseAmount} {invoice.coin})
              </p>
              {walletBalance !== null && (
                <p className="text-xs font-mono font-bold text-[#5E8C1F]">
                  New Wallet Balance: ₹{walletBalance.toFixed(2)}
                </p>
              )}
            </div>
            <div className="pt-2 flex justify-center gap-3">
              <Link
                href="/wallet"
                className="px-5 py-2.5 rounded-xl bg-[#111413] text-[#D4F04F] text-xs font-bold"
              >
                Go to Wallet
              </Link>
              <button
                type="button"
                onClick={() => {
                  setInvoice(null);
                  setErrorMsg(null);
                }}
                className="px-5 py-2.5 rounded-xl border border-[#E4E0D3] text-xs font-bold text-[#111413] cursor-pointer"
              >
                New Deposit
              </button>
            </div>
          </div>
        ) : invoice.status === "expired" ? (
          /* STATUS: EXPIRED */
          <div className="py-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 mx-auto flex items-center justify-center">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#111413]">Invoice Expired</h2>
              <p className="text-xs text-[#5B625F] mt-1">
                The 60-minute payment window has ended.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setInvoice(null);
                setErrorMsg(null);
              }}
              className="px-5 py-2.5 rounded-xl bg-[#111413] text-[#D4F04F] text-xs font-bold cursor-pointer"
            >
              Start New Deposit
            </button>
          </div>
        ) : (
          /* STATUS: REJECTED / REVIEW / CANCELLED */
          <div className="py-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 mx-auto flex items-center justify-center">
              <XCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h2 className="text-lg font-bold text-[#111413]">
                {invoice.status === "review" ? "Under Manual Review" : "Verification Failed"}
              </h2>
              <p className="text-xs text-[#5B625F]">
                {invoice.lastError || "Please contact support with your Invoice ID."}
              </p>
              <p className="text-[11px] font-mono text-[#111413] pt-1">Invoice ID: {invoice.id}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setInvoice(null);
                setErrorMsg(null);
              }}
              className="px-5 py-2.5 rounded-xl bg-[#111413] text-[#D4F04F] text-xs font-bold cursor-pointer"
            >
              Start New Deposit
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
