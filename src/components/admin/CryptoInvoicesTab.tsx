"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2, RefreshCw, ShieldAlert, XCircle } from "lucide-react";
import { toast } from "sonner";

export function CryptoInvoicesTab() {
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [actingId, setActingId] = useState<string | null>(null);

  async function loadQueue() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/crypto-invoices", { cache: "no-store" });
      const data = await res.json();
      if (data.success) {
        setInvoices(data.invoices || []);
      } else {
        toast.error(data.error || "Failed to load crypto review queue");
      }
    } catch {
      toast.error("Failed to load crypto review queue");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadQueue();
  }, []);

  async function handleAction(invoiceId: string, action: "approve" | "reject") {
    setActingId(`${invoiceId}:${action}`);
    try {
      const res = await fetch("/api/admin/crypto-invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId, action }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(action === "approve" ? "Invoice credited to user wallet." : "Invoice rejected.");
        await loadQueue();
      } else {
        toast.error(data.error || "Action failed.");
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setActingId(null);
    }
  }

  return (
    <div className="bg-white rounded-3xl border border-[#DEE0ED] p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#252943] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600" />
            <span>Crypto (USDT / USDC) Review &amp; Audit Queue</span>
          </h3>
          <p className="text-xs text-[#252943]/60">
            Inspect flagged/rejected on-chain deposits, view TxID attempt logs, and manually approve or reject.
          </p>
        </div>
        <button
          type="button"
          onClick={loadQueue}
          className="px-3 py-1.5 rounded-xl border border-[#DEE0ED] text-xs font-semibold text-[#252943] hover:bg-gray-50 flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#252943]/60">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading crypto invoices...
        </div>
      ) : invoices.length === 0 ? (
        <div className="py-8 text-center text-xs text-[#252943]/60">
          No crypto invoices in review or rejected queue.
        </div>
      ) : (
        <div className="space-y-3">
          {invoices.map((inv) => {
            const canAct = ["review", "rejected", "confirming"].includes(inv.status);
            return (
              <div
                key={inv.id}
                className="p-4 rounded-2xl border border-[#DEE0ED] bg-[#FAF9F5] space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-[#111413]">
                        {inv.id}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-white border border-[#DEE0ED]">
                        {inv.status}
                      </span>
                      <span className="text-xs font-semibold text-[#111413]">
                        @{inv.user?.username || inv.userId}
                      </span>
                    </div>
                    <div className="text-xs text-[#5B625F]">
                      {inv.payAmount} {inv.coin} ({inv.network}) → <strong>₹{Number(inv.creditInr).toFixed(2)}</strong>
                      {inv.txid ? ` • TxID: ${inv.txid}` : ""}
                    </div>
                    {inv.lastError && (
                      <div className="text-[11px] text-rose-700 font-medium">{inv.lastError}</div>
                    )}
                  </div>

                  {canAct && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={actingId !== null}
                        onClick={() => handleAction(inv.id, "approve")}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve &amp; Credit
                      </button>
                      <button
                        type="button"
                        disabled={actingId !== null}
                        onClick={() => handleAction(inv.id, "reject")}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>

                {Array.isArray(inv.attempts) && inv.attempts.length > 0 && (
                  <div className="pt-2 border-t border-[#E4E0D3] space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#5B625F]">
                      Audit Log ({inv.attempts.length})
                    </div>
                    <div className="max-h-28 overflow-y-auto space-y-1 text-[11px] font-mono">
                      {inv.attempts.map((a: any) => (
                        <div key={a.id} className="text-[#5B625F]">
                          [{new Date(a.createdAt).toLocaleString()}] <strong>{a.result}</strong> — {a.reason || a.txid}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
