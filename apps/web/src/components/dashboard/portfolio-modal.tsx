"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Loader2, Wallet, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface PortfolioToken {
  symbol: string;
  name?: string;
  balance: string;
  balanceHuman?: string;
  valueUsd?: number;
}

interface PortfolioData {
  nativeCspr: PortfolioToken;
  tokens: PortfolioToken[];
  totalValueUsd?: number;
}

interface PortfolioModalProps {
  agentId: string;
  open: boolean;
  onClose: () => void;
}

function formatUsd(value?: number) {
  if (value == null || !Number.isFinite(value)) return null;
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

function TokenRow({
  token,
  accent,
}: {
  token: PortfolioToken;
  accent?: "gold" | "cyan";
}) {
  const display =
    token.balanceHuman && token.balanceHuman !== token.balance
      ? token.balanceHuman
      : token.balance;
  const usd = formatUsd(token.valueUsd);

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5",
        accent === "gold"
          ? "border-[#F6B317]/20 bg-[#F6B317]/[0.06]"
          : "border-white/[0.08] bg-black/30",
      )}
    >
      <div className="min-w-0">
        <p className="font-medium text-white">{token.symbol}</p>
        {token.name && token.name !== token.symbol && (
          <p className="truncate text-[11px] text-zinc-500">{token.name}</p>
        )}
      </div>
      <div className="shrink-0 text-right">
        <p className="font-mono text-sm tabular-nums text-zinc-200">{display}</p>
        {usd && <p className="text-[11px] text-zinc-500">{usd}</p>}
      </div>
    </div>
  );
}

export function PortfolioModal({ agentId, open, onClose }: PortfolioModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/agents/${agentId}/portfolio`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to load portfolio");
        setPortfolio(null);
        return;
      }
      setPortfolio(data.portfolio ?? null);
    } catch {
      setError("Network error loading portfolio");
      setPortfolio(null);
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  if (!open) return null;

  const totalUsd = formatUsd(portfolio?.totalValueUsd);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/80 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="portfolio-title"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Close portfolio"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[#F6B317]/20 bg-[#0a0a0c] shadow-[0_24px_80px_rgba(0,0,0,0.6)]">
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl border border-[#F6B317]/25 bg-[#F6B317]/10">
              <Wallet className="size-4 text-[#FFD970]" />
            </div>
            <div>
              <h2
                id="portfolio-title"
                className="font-heading text-base font-semibold text-white"
              >
                Agent portfolio
              </h2>
              <p className="text-[11px] text-zinc-500">
                Operating wallet token balances
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-white"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="max-h-[min(70vh,480px)] overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="size-6 animate-spin text-[#F6B317]" />
            </div>
          ) : error ? (
            <div className="py-8 text-center">
              <p className="text-sm text-red-400">{error}</p>
              <button
                type="button"
                onClick={load}
                className="mt-3 text-xs font-medium text-[#FFD970] hover:underline"
              >
                Retry
              </button>
            </div>
          ) : portfolio ? (
            <div className="space-y-4">
              {totalUsd && (
                <div className="rounded-xl border border-[#65D8FF]/20 bg-[#65D8FF]/5 px-4 py-3 text-center">
                  <p className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
                    Estimated total
                  </p>
                  <p className="mt-0.5 font-heading text-2xl font-bold text-[#65D8FF]">
                    {totalUsd}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
                  Native
                </p>
                <TokenRow token={portfolio.nativeCspr} accent="gold" />
              </div>

              {portfolio.tokens.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
                    Tokens
                  </p>
                  <div className="space-y-1.5">
                    {portfolio.tokens.map((token) => (
                      <TokenRow key={token.symbol} token={token} />
                    ))}
                  </div>
                </div>
              ) : (
                <p className="rounded-lg border border-dashed border-white/[0.08] py-6 text-center text-xs text-zinc-500">
                  No CEP-18 token balances detected
                </p>
              )}
            </div>
          ) : null}
        </div>

        <div className="border-t border-white/[0.06] px-5 py-3">
          <a
            href="https://testnet.cspr.live"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 transition-colors hover:text-[#65D8FF]"
          >
            View on CSPR.live
            <ExternalLink className="size-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
