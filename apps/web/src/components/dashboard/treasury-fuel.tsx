"use client";

import { useCallback, useEffect, useState } from "react";
import { PieChart } from "lucide-react";
import { CsprAmount } from "@/components/dashboard/cspr-amount";
import { PortfolioModal } from "@/components/dashboard/portfolio-modal";
import { WithdrawModal } from "@/components/dashboard/withdraw-modal";
import { OpsCard, ProgressBar } from "@/components/dashboard/ops-ui";
import type { AgentOpsSnapshot } from "@/components/dashboard/ops-types";
import { formatCsprDisplay, formatCsprSigned } from "@/lib/casper-balance";
import { getCasperExplorerTxUrl } from "@/lib/casper-explorer";

interface WithdrawableAsset {
  symbol: string;
  name?: string;
  balanceHuman: string;
  balanceRaw: string;
  decimals: number;
  contractPackageHash?: string;
  kind: "native" | "token";
}

export function TreasuryCard({
  ops,
  agentId,
  onWithdrawComplete,
}: {
  ops: AgentOpsSnapshot;
  agentId: string;
  onWithdrawComplete?: () => void;
}) {
  const { treasury } = ops;
  const [success, setSuccess] = useState<{
    message: string;
    txHash?: string;
  } | null>(null);
  const [portfolioOpen, setPortfolioOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [assetCount, setAssetCount] = useState<number | null>(null);
  const [withdrawAssets, setWithdrawAssets] = useState<WithdrawableAsset[]>(
    [],
  );

  const loadPortfolioMeta = useCallback(async () => {
    try {
      const res = await fetch(`/api/agents/${agentId}/portfolio`);
      if (!res.ok) return;
      const data = await res.json();
      const portfolio = data.portfolio;
      if (!portfolio) return;

      const nativeHuman =
        portfolio.nativeCspr?.balanceHuman ??
        portfolio.nativeCspr?.balance ??
        "0";
      const nativeAmount = Number(String(nativeHuman).replace(/,/g, "")) || 0;
      const tokens = Array.isArray(portfolio.tokens) ? portfolio.tokens : [];

      let count = tokens.length;
      if (nativeAmount > 0) count += 1;
      setAssetCount(count);

      const assets: WithdrawableAsset[] = [];
      if (nativeAmount > 0) {
        assets.push({
          symbol: "CSPR",
          name: portfolio.nativeCspr?.name ?? "Casper",
          balanceHuman: nativeHuman,
          balanceRaw: portfolio.nativeCspr?.balance ?? nativeHuman,
          decimals: portfolio.nativeCspr?.decimals ?? 9,
          kind: "native",
        });
      }
      for (const token of tokens) {
        assets.push({
          symbol: token.symbol,
          name: token.name,
          balanceHuman: token.balanceHuman ?? token.balance,
          balanceRaw: token.balance,
          decimals: token.decimals ?? 9,
          contractPackageHash: token.contractHash,
          kind: "token",
        });
      }
      setWithdrawAssets(assets);
    } catch {
      /* keep last snapshot */
    }
  }, [agentId]);

  useEffect(() => {
    if (portfolioOpen || withdrawOpen) return;
    loadPortfolioMeta();
  }, [portfolioOpen, withdrawOpen, loadPortfolioMeta]);

  const rows = [
    { label: "Today's PnL", value: treasury.todayPnl, sign: treasury.todayPnl >= 0 ? "+" as const : "" as const },
    { label: "Marketplace spend", value: treasury.marketplace, sign: "-" as const },
    { label: "Compute spend", value: treasury.compute, sign: "-" as const },
    { label: "Humans spend", value: treasury.humans, sign: "-" as const },
  ];

  return (
    <OpsCard emphasis="primary" accent="gold" data-tour="treasury">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-heading text-base font-semibold text-white">
            Treasury
          </h3>
          <p className="mt-0.5 text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
            Operating wallet
          </p>
        </div>
        <p className="shrink-0 text-right font-heading text-2xl font-bold text-[#FFD970] md:text-3xl">
          <CsprAmount
            amount={treasury.currentAmount}
            showSuffix
            suffixClassName="text-sm font-normal"
          />
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-white/[0.06] pt-4">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-2 text-xs"
          >
            <span className="truncate text-zinc-500">{row.label}</span>
            <span
              className={
                row.sign === "+"
                  ? "shrink-0 font-mono tabular-nums font-medium text-emerald-400"
                  : "shrink-0 font-mono tabular-nums font-medium text-zinc-400"
              }
            >
              {row.sign}
              {formatCsprDisplay(Math.abs(row.value))}
            </span>
          </div>
        ))}
        <div className="col-span-2 flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-xs">
          <span className="font-medium text-zinc-300">Net PnL today</span>
          <span
            className={
              treasury.net >= 0
                ? "font-heading text-base font-bold text-[#FFD970]"
                : "font-heading text-base font-bold text-red-400"
            }
          >
            {formatCsprSigned(treasury.net)}
          </span>
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={() => setPortfolioOpen(true)}
          className="relative flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#65D8FF]/25 bg-[#65D8FF]/10 text-xs font-semibold text-[#65D8FF] transition-colors hover:bg-[#65D8FF]/15"
        >
          <PieChart className="size-3.5 shrink-0" />
          View portfolio
          {assetCount != null && assetCount > 0 && (
            <span className="absolute -right-1 -top-1 min-w-[1.125rem] rounded-full bg-[#65D8FF] px-1 text-center text-[9px] font-bold leading-4 text-[#0a0a0c] shadow-sm">
              +{assetCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setWithdrawOpen(true)}
          className="h-9 flex-1 rounded-lg border border-[#F6B317]/25 bg-[#F6B317]/10 text-xs font-semibold text-[#FFD970] transition-colors hover:bg-[#F6B317]/15"
        >
          Withdraw earnings
        </button>
      </div>

      {success && (
        <div className="mt-3 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-2.5">
          <p className="text-xs font-medium text-emerald-300">{success.message}</p>
          {success.txHash && (
            <a
              href={getCasperExplorerTxUrl(success.txHash)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-block text-[11px] font-semibold text-[#65D8FF] underline underline-offset-2 hover:text-[#65D8FF]/80"
            >
              View on explorer
            </a>
          )}
        </div>
      )}

      <PortfolioModal
        agentId={agentId}
        open={portfolioOpen}
        onClose={() => setPortfolioOpen(false)}
      />
      <WithdrawModal
        agentId={agentId}
        open={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        availableCspr={treasury.currentAmount}
        operatingReserveCspr={treasury.operatingReserveCspr}
        assets={withdrawAssets}
        onSuccess={(result) => {
          setSuccess(result);
          onWithdrawComplete?.();
          loadPortfolioMeta();
        }}
      />
    </OpsCard>
  );
}

export function AiFuelCard({ ops }: { ops: AgentOpsSnapshot }) {
  const { fuel } = ops;

  return (
    <OpsCard emphasis="primary" accent="cyan" data-tour="ai-fuel">
      <h3 className="font-heading text-base font-semibold text-white">
        AI Fuel
      </h3>
      <p className="mt-0.5 text-xs text-zinc-500">
        Compute credits powering autonomous work
      </p>

      <ProgressBar value={fuel.fillPercent} className="mt-4 h-2.5" />

      <p className="mt-2.5 font-heading text-xl font-bold text-[#65D8FF] md:text-2xl">
        {fuel.credits.toLocaleString()}
        <span className="ml-1.5 text-xs font-normal text-zinc-500">
          credits
        </span>
      </p>

      <div className="mt-4 space-y-1.5 text-xs">
        <div className="flex justify-between">
          <span className="text-zinc-500">Estimated runtime</span>
          <span className="text-zinc-300">{fuel.estimatedRuntimeDays} days</span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-500">Auto top-up</span>
          <span
            className={
              fuel.autoTopUpEnabled ? "text-emerald-400" : "text-zinc-500"
            }
          >
            {fuel.autoTopUpEnabled ? "Enabled" : "Disabled"}
          </span>
        </div>
        {fuel.autoTopUpEnabled && (
          <div className="flex justify-between">
            <span className="text-zinc-500">Treasury → credits</span>
            <span className="text-zinc-300">{fuel.creditTopUpPercent}%</span>
          </div>
        )}
      </div>
    </OpsCard>
  );
}
