"use client";

import { useState } from "react";
import { Bot, Loader2, Zap } from "lucide-react";
import {
  resolveAgentPulseMode,
  type AgentPulseMode,
} from "@/components/dashboard/agent-pulse-rail";
import type { AgentOpsSnapshot } from "@/components/dashboard/ops-types";
import { useCountdown } from "@/components/dashboard/use-agent-ops";
import { cn } from "@/lib/utils";

const MODE_RING: Record<
  AgentPulseMode,
  {
    ring: string;
    dot: string;
    vitality: string;
    activity: string | null;
    text: string;
  }
> = {
  running: {
    ring: "from-emerald-400/80 via-emerald-400/10 to-emerald-400/80",
    dot: "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]",
    vitality: "Alive",
    activity: "Running",
    text: "text-emerald-400",
  },
  sleeping: {
    ring: "from-[#FFD970]/90 via-[#F6B317]/10 to-[#FFD970]/90",
    dot: "bg-[#FFD970] shadow-[0_0_10px_rgba(255,217,112,0.65)] animate-agent-core-breathe",
    vitality: "Alive",
    activity: "Sleeping",
    text: "text-[#FFD970]",
  },
  stopped: {
    ring: "from-red-400/70 via-red-400/10 to-red-400/70",
    dot: "bg-red-400/80",
    vitality: "Offline",
    activity: null,
    text: "text-red-400",
  },
};

interface DashboardHeaderStatusProps {
  agentId?: string;
  agentName?: string;
  ops: AgentOpsSnapshot | null;
  loading?: boolean;
  agentCount?: number;
  onCycleQueued?: () => void;
}

export function DashboardHeaderStatus({
  agentId,
  agentName,
  ops,
  loading,
  agentCount = 0,
  onCycleQueued,
}: DashboardHeaderStatusProps) {
  const countdown = useCountdown(ops?.ops.nextCycleIn);
  const [triggering, setTriggering] = useState(false);

  if (agentCount === 0) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-2.5">
        <div className="relative flex size-11 items-center justify-center">
          <span className="absolute inset-0 animate-pulse-glow rounded-full border border-[#F6B317]/25" />
          <span className="relative size-2 rounded-full bg-zinc-600" />
        </div>
        <div>
          <p className="text-sm font-medium text-zinc-400">No agents yet</p>
          <p className="text-[11px] text-zinc-600">
            Deploy from your profile menu →
          </p>
        </div>
      </div>
    );
  }

  if (loading || !ops || !agentName) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-4 py-2.5">
        <div className="size-11 animate-pulse rounded-full bg-white/[0.06]" />
        <div className="space-y-2">
          <div className="h-3 w-24 animate-pulse rounded bg-white/[0.06]" />
          <div className="h-2.5 w-16 animate-pulse rounded bg-white/[0.04]" />
        </div>
      </div>
    );
  }

  const mode = resolveAgentPulseMode(
    ops.agent.status,
    ops.ops.state,
    ops.ops.inLongSleep,
  );
  const meta = MODE_RING[mode];
  const task =
    ops.ops.currentTask.length > 48
      ? `${ops.ops.currentTask.slice(0, 48)}…`
      : ops.ops.currentTask;

  const showRunNow =
    agentId &&
    ops.agent.status === "ACTIVE" &&
    (mode === "sleeping" || mode === "running");

  const triggerCycle = async () => {
    if (!agentId) return;
    setTriggering(true);
    try {
      const res = await fetch(`/api/agents/${agentId}/cycle-now`, {
        method: "POST",
      });
      if (res.ok) onCycleQueued?.();
    } finally {
      setTriggering(false);
    }
  };

  return (
    <div
      data-tour="agent-status"
      className={cn(
        "relative flex max-w-sm items-center gap-3 rounded-2xl border bg-white/[0.02] px-3 py-2.5 pr-2 sm:max-w-md sm:px-4 sm:pr-3",
        mode === "running" && "border-emerald-500/20",
        mode === "sleeping" && "border-[#F6B317]/20",
        mode === "stopped" && "border-red-500/15",
      )}
    >
      <div className="relative size-14 shrink-0 sm:size-16">
        <div
          className={cn(
            "absolute inset-0 rounded-full bg-gradient-to-tr opacity-90 blur-[0.5px] animate-spin-slow",
            meta.ring,
          )}
          aria-hidden
        />
        <div className="absolute inset-[4px] flex items-center justify-center rounded-full bg-[#0a0a0b] sm:inset-[5px]">
          <Bot
            className={cn(
              "size-6 sm:size-7",
              mode === "running" && "text-emerald-400",
              mode === "sleeping" && "text-[#FFD970]",
              mode === "stopped" && "text-red-400/80",
            )}
          />
        </div>
        <span
          className={cn(
            "absolute bottom-0.5 right-0.5 size-2.5 rounded-full border-2 border-[#050505]",
            meta.dot,
            mode === "running" && "animate-pulse-glow",
          )}
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <p className="truncate font-heading text-sm font-semibold text-white">
            {agentName}
          </p>
          <span
            className={cn(
              "text-[10px] font-bold tracking-[0.18em] uppercase",
              meta.text,
            )}
          >
            {meta.vitality}
          </span>
          {meta.activity && (
            <span className="text-[10px] font-medium text-zinc-500">
              · {meta.activity}
            </span>
          )}
        </div>
        <p className="mt-0.5 line-clamp-1 text-[11px] text-zinc-500">
          {task}
        </p>
        {ops.ops.nextCycleIn != null && ops.ops.nextCycleIn > 0 && (
          <p className="mt-1 font-mono text-[10px] text-zinc-500">
            {mode === "sleeping" ? "Next burst" : "Next run"}{" "}
            <span className={cn("font-semibold", meta.text)}>
              {countdown.label}
            </span>
          </p>
        )}
      </div>

      <div className="hidden items-end gap-[2px] self-stretch sm:flex" aria-hidden>
        {Array.from({ length: 12 }).map((_, index) => (
          <span
            key={index}
            className={cn(
              "w-[2px] rounded-full",
              mode === "running" && "h-3 animate-agent-tick-chase bg-emerald-400/80",
              mode === "sleeping" &&
                "h-2 animate-agent-tick-sleep bg-[#FFD970]/80",
              mode === "stopped" &&
                "h-2 animate-agent-tick-stopped bg-red-400/70",
            )}
            style={{
              animationDelay:
                mode === "running"
                  ? `${(index * 2.4) / 12}s`
                  : `${index * 0.05}s`,
            }}
          />
        ))}
      </div>

      {showRunNow && (
        <button
          type="button"
          disabled={triggering}
          onClick={triggerCycle}
          title="Run cycle now"
          className={cn(
            "absolute top-1.5 right-1.5 z-10 flex h-5 items-center gap-0.5 rounded-md border px-1.5",
            "text-[9px] font-semibold leading-none transition-colors",
            "disabled:cursor-not-allowed disabled:opacity-50",
            mode === "sleeping"
              ? "border-[#F6B317]/30 bg-[#F6B317]/10 text-[#FFD970] hover:bg-[#F6B317]/15"
              : "border-emerald-500/25 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/15",
          )}
        >
          {triggering ? (
            <Loader2 className="size-2.5 animate-spin" />
          ) : (
            <Zap className="size-2.5" />
          )}
          Run now
        </button>
      )}
    </div>
  );
}
