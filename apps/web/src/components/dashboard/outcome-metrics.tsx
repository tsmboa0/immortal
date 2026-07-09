"use client";

import { Activity, Brain, Target, TrendingUp } from "lucide-react";
import { CsprAmount } from "@/components/dashboard/cspr-amount";
import { OpsCard, ProgressBar } from "@/components/dashboard/ops-ui";
import type { AgentOpsSnapshot } from "@/components/dashboard/ops-types";
import { formatCsprDisplay } from "@/lib/casper-balance";
import { cn } from "@/lib/utils";

export function OutcomeMetricsGrid({ ops }: { ops: AgentOpsSnapshot }) {
  const { ops: live } = ops;
  const profitPositive = live.todayProfit >= 0;

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-tour="metrics-grid">
      <Metric
        icon={TrendingUp}
        label="Today's PnL"
        value={`${profitPositive ? "+" : ""}${formatCsprDisplay(Math.abs(live.todayProfit))} CSPR`}
        sub={
          live.todayProfitChange !== 0
            ? `${live.todayProfitChange > 0 ? "↑" : "↓"} ${Math.abs(live.todayProfitChange)}% vs yesterday`
            : "Wallet PnL since UTC midnight"
        }
        accent="gold"
      />
      <Metric
        icon={Target}
        label="Current objective"
        value={
          live.currentObjective.length > 24
            ? `${live.currentObjective.slice(0, 24)}…`
            : live.currentObjective
        }
        sub={`${live.objectiveProgress}% progress`}
        accent="cyan"
        footer={
          <ProgressBar
            value={live.objectiveProgress}
            className="mt-2 h-1.5"
          />
        }
      />
      <Metric
        icon={Brain}
        label="Current task"
        value={
          live.currentTask.length > 30
            ? `${live.currentTask.slice(0, 30)}…`
            : live.currentTask
        }
        sub={live.state === "executing" ? "In progress…" : "Latest activity"}
        accent="violet"
      />
      <Metric
        icon={Activity}
        label="Agent health"
        value={live.health}
        sub={`${live.successRate}% · ${live.successfulExecutions} runs`}
        accent="emerald"
        footer={
          <ProgressBar
            value={live.healthScore}
            className="mt-2 h-1.5"
            barClassName="from-emerald-400 to-emerald-500"
          />
        }
      />
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  sub,
  accent,
  footer,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  sub: string;
  accent: "gold" | "cyan" | "emerald" | "violet";
  footer?: React.ReactNode;
}) {
  const colors = {
    gold: "text-[#FFD970]",
    cyan: "text-[#65D8FF]",
    emerald: "text-emerald-400",
    violet: "text-violet-300",
  };

  return (
    <OpsCard emphasis="subtle" accent={accent} className="!p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
            {label}
          </p>
          <p
            className={cn(
              "mt-1 font-heading text-base font-bold leading-snug tracking-tight",
              colors[accent],
            )}
          >
            {value}
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-500">
            {sub}
          </p>
        </div>
        <div
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.04]",
            colors[accent],
          )}
        >
          <Icon className="size-3.5" />
        </div>
      </div>
      {footer}
    </OpsCard>
  );
}

export function OperationalMetricsRow({ ops }: { ops: AgentOpsSnapshot }) {
  const { ops: live } = ops;

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <OpsCard emphasis="subtle" accent="cyan">
        <p className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
          Rest between bursts
        </p>
        <p className="mt-2 font-heading text-2xl font-bold text-white">
          {live.longSleepLabel ?? "—"}
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          ~{live.workCyclesPerDay} cycles/day ·{" "}
          {ops.agent.mode.charAt(0)}
          {ops.agent.mode.slice(1).toLowerCase()} pace
        </p>
      </OpsCard>
      <OpsCard emphasis="subtle" accent="emerald">
        <p className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
          Success rate
        </p>
        <p className="mt-2 font-heading text-2xl font-bold text-emerald-400">
          {live.successRate}%
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          {live.successfulExecutions} successful executions
        </p>
      </OpsCard>
      <OpsCard emphasis="subtle" accent="gold">
        <p className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
          Treasury balance
        </p>
        <p className="mt-2 font-heading text-2xl font-bold text-[#FFD970]">
          <CsprAmount
            amount={ops.treasury.currentAmount}
            suffixClassName="text-base font-normal"
          />
        </p>
        <p className="mt-1 text-xs text-zinc-500">Operating wallet on testnet</p>
      </OpsCard>
    </div>
  );
}
