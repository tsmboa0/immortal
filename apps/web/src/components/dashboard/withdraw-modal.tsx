"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, CheckCircle2, ExternalLink, Loader2, X } from "lucide-react";
import { CsprAmount } from "@/components/dashboard/cspr-amount";
import { getCasperExplorerTxUrl } from "@/lib/casper-explorer";
import { cn } from "@/lib/utils";

interface WithdrawableAsset {
  symbol: string;
  name?: string;
  balanceHuman: string;
  balanceRaw: string;
  decimals: number;
  contractPackageHash?: string;
  kind: "native" | "token";
}

interface WithdrawModalProps {
  agentId: string;
  open: boolean;
  onClose: () => void;
  availableCspr: number;
  operatingReserveCspr?: number;
  assets?: WithdrawableAsset[];
  onSuccess?: (result: { message: string; txHash?: string }) => void;
}

function parseDisplayAmount(value: string): number {
  return Number(value.replace(/,/g, "")) || 0;
}

function formatMaxAmount(
  asset: WithdrawableAsset,
  availableCspr: number,
  operatingReserveCspr: number,
): string {
  if (asset.kind === "native") {
    return Math.max(0, availableCspr - operatingReserveCspr).toFixed(2);
  }
  return asset.balanceHuman.replace(/,/g, "");
}

export function WithdrawModal({
  agentId,
  open,
  onClose,
  availableCspr,
  operatingReserveCspr = 500,
  assets = [],
  onSuccess,
}: WithdrawModalProps) {
  const [selectedSymbol, setSelectedSymbol] = useState("CSPR");
  const [amount, setAmount] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    message: string;
    txHash?: string;
  } | null>(null);

  const selectableAssets = useMemo(
    () =>
      assets.length > 0
        ? assets
        : availableCspr > 0
          ? [
              {
                symbol: "CSPR",
                name: "Casper",
                balanceHuman: String(availableCspr),
                balanceRaw: String(availableCspr),
                decimals: 9,
                kind: "native" as const,
              },
            ]
          : [],
    [assets, availableCspr],
  );

  const selectedAsset =
    selectableAssets.find((asset) => asset.symbol === selectedSymbol) ??
    selectableAssets[0];

  const showTokenSelect = selectableAssets.length > 1;

  useEffect(() => {
    if (!open) return;
    setAmount("");
    setError(null);
    setSuccess(null);
    setSelectedSymbol(selectableAssets[0]?.symbol ?? "CSPR");
  }, [open, selectableAssets]);

  const maxWithdraw = selectedAsset
    ? formatMaxAmount(selectedAsset, availableCspr, operatingReserveCspr)
    : "0";

  const submit = async () => {
    if (!selectedAsset) return;

    const value = Number.parseFloat(amount);
    if (!Number.isFinite(value) || value <= 0) {
      setError(`Enter an amount greater than 0 ${selectedAsset.symbol}`);
      return;
    }

    setWithdrawing(true);
    setError(null);
    try {
      const body =
        selectedAsset.kind === "native"
          ? { token: "CSPR", amountCspr: value }
          : { token: selectedAsset.symbol, amount };

      const res = await fetch(`/api/agents/${agentId}/withdraw`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Withdrawal failed");
        return;
      }
      const result = {
        message: data.message ?? "Withdrawal complete",
        txHash: data.txHash as string | undefined,
      };
      setSuccess(result);
      onSuccess?.(result);
    } catch {
      setError("Network error — try again");
    } finally {
      setWithdrawing(false);
    }
  };

  const dismiss = () => {
    setSuccess(null);
    onClose();
  };

  if (!open) return null;

  const isNative = selectedAsset?.kind === "native";

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/80 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="withdraw-title"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Close"
        onClick={dismiss}
      />

      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[#F6B317]/20 bg-[#0a0a0c] shadow-[0_24px_80px_rgba(0,0,0,0.6)]">
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                "flex size-10 items-center justify-center rounded-xl border",
                success
                  ? "border-emerald-500/30 bg-emerald-500/10"
                  : "border-[#F6B317]/25 bg-[#F6B317]/10",
              )}
            >
              {success ? (
                <CheckCircle2 className="size-4 text-emerald-400" />
              ) : (
                <ArrowUpRight className="size-4 text-[#FFD970]" />
              )}
            </div>
            <div>
              <h2
                id="withdraw-title"
                className="font-heading text-base font-semibold text-white"
              >
                {success ? "Withdrawal sent" : "Withdraw earnings"}
              </h2>
              <p className="text-[11px] text-zinc-500">
                {success
                  ? "Funds are on their way to your creator wallet"
                  : "Transfer treasury assets to your creator wallet"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismiss}
            className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-white"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        {success ? (
          <div className="space-y-4 px-5 py-5">
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-4 py-4">
              <p className="text-sm font-medium text-emerald-300">
                {success.message}
              </p>
              {success.txHash && (
                <a
                  href={getCasperExplorerTxUrl(success.txHash)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#65D8FF] underline-offset-2 hover:underline"
                >
                  View on explorer
                  <ExternalLink className="size-3.5" />
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={dismiss}
              className="flex h-10 w-full items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-sm font-semibold text-zinc-200 transition-colors hover:bg-white/[0.08]"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="space-y-4 px-5 py-4">
            {showTokenSelect && (
              <div>
                <label
                  htmlFor="withdraw-token"
                  className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase"
                >
                  Token
                </label>
                <select
                  id="withdraw-token"
                  value={selectedAsset?.symbol ?? "CSPR"}
                  onChange={(e) => {
                    setSelectedSymbol(e.target.value);
                    setAmount("");
                  }}
                  className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-black/30 px-3 text-sm text-zinc-200 outline-none focus:border-[#F6B317]/40"
                >
                  {selectableAssets.map((asset) => (
                    <option key={asset.symbol} value={asset.symbol}>
                      {asset.symbol}
                      {asset.name && asset.name !== asset.symbol
                        ? ` — ${asset.name}`
                        : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="rounded-xl border border-white/[0.08] bg-black/30 px-4 py-3">
              <p className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
                Available
              </p>
              <p className="mt-1 font-heading text-xl font-bold text-[#FFD970]">
                {isNative ? (
                  <CsprAmount amount={availableCspr} showSuffix />
                ) : (
                  <>
                    {selectedAsset?.balanceHuman}{" "}
                    <span className="text-sm font-normal text-zinc-500">
                      {selectedAsset?.symbol}
                    </span>
                  </>
                )}
              </p>
            </div>

            <div>
              <label
                htmlFor="withdraw-amount"
                className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase"
              >
                Amount to withdraw
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="withdraw-amount"
                  type="number"
                  min="0"
                  step={isNative ? "0.01" : "0.0001"}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="h-10 flex-1 rounded-lg border border-white/10 bg-black/30 px-3 font-mono text-sm text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-[#F6B317]/40"
                />
                <button
                  type="button"
                  onClick={() => setAmount(maxWithdraw)}
                  disabled={parseDisplayAmount(maxWithdraw) <= 0}
                  className="h-10 shrink-0 rounded-lg border border-white/10 px-3 text-xs font-medium text-zinc-400 transition-colors hover:border-[#F6B317]/30 hover:text-[#FFD970] disabled:opacity-40"
                >
                  Max
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-zinc-600">
                {isNative
                  ? `Max leaves ~${operatingReserveCspr.toLocaleString()} CSPR in the operating wallet for gas and trading.`
                  : "Token transfers execute on Casper testnet. Gas is paid in CSPR from the operating wallet."}
              </p>
            </div>

            {error && (
              <p className="text-xs text-red-400">{error}</p>
            )}

            <button
              type="button"
              onClick={submit}
              disabled={withdrawing || !amount || !selectedAsset}
              className={cn(
                "flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#F6B317]/30 bg-[#F6B317]/10 text-sm font-semibold text-[#FFD970] transition-colors hover:bg-[#F6B317]/15 disabled:opacity-50",
              )}
            >
              {withdrawing ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Withdrawing…
                </>
              ) : (
                `Withdraw ${selectedAsset?.symbol ?? "CSPR"}`
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
