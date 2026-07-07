"use client";

import { useState } from "react";
import { Loader2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AgentOpsSnapshot } from "@/components/dashboard/ops-types";
import { useCountdown } from "@/components/dashboard/use-agent-ops";
import { cn } from "@/lib/utils";

const SEGMENT_COUNT = 20;

export type AgentPulseMode = "running" | "sleeping" | "stopped";

export function resolveAgentPulseMode(
  agentStatus: string,
  opsState: AgentOpsSnapshot["ops"]["state"],
  inLongSleep?: boolean,
): AgentPulseMode {
  if (agentStatus !== "ACTIVE") return "stopped";
  if (inLongSleep || opsState === "sleeping") return "sleeping";
  if (opsState === "thinking" || opsState === "executing") return "running";
  return "stopped";
}

const MODE_META: Record<
  AgentPulseMode,
  {
    label: string;
    sublabel: string;
    border: string;
    bg: string;
    segment: string;
    glow: string;
    text: string;
  }
> = {
  running: {
    label: "Running",
    sublabel: "Autonomous cycle in progress",
    border: "border-emerald-500/25",
    bg: "from-emerald-500/[0.07] via-transparent to-transparent",
    segment: "bg-emerald-400",
    glow: "shadow-[0_0_10px_rgba(52,211,153,0.75)]",
    text: "text-emerald-400",
  },
  sleeping: {
    label: "Sleeping",
    sublabel: "Long rest between work bursts",
    border: "border-[#F6B317]/30",
    bg: "from-[#F6B317]/[0.08] via-transparent to-transparent",
    segment: "bg-[#FFD970]",
    glow: "shadow-[0_0_8px_rgba(255,217,112,0.55)]",
    text: "text-[#FFD970]",
  },
  stopped: {
    label: "Offline",
    sublabel: "Agent paused or needs attention",
    border: "border-red-500/25",
    bg: "from-red-500/[0.06] via-transparent to-transparent",
    segment: "bg-red-400",
    glow: "shadow-[0_0_6px_rgba(248,113,113,0.45)]",
    text: "text-red-400",
  },
};

interface AgentPulseRailProps {
  ops: AgentOpsSnapshot;
  agentId: string;
  onCycleQueued?: () => void;
  compact?: boolean;
}

export function AgentPulseRail({
  ops,
  agentId,
  onCycleQueued,
  compact = false,
}: AgentPulseRailProps) {
  const { agent, ops: live } = ops;
  const mode = resolveAgentPulseMode(agent.status, live.state, live.inLongSleep);
  const meta = MODE_META[mode];
  const burstLabel =
    live.burstRunsCompleted != null &&
    live.burstRunTotal != null &&
    live.burstRunsCompleted > 0 &&
    !live.inLongSleep
      ? `Burst ${live.burstRunsCompleted}/${live.burstRunTotal}`
      : null;
  const runningSublabel = burstLabel
    ? `${burstLabel} — active work period`
    : meta.sublabel;
  const countdown = useCountdown(live.nextCycleIn);
  const [triggering, setTriggering] = useState(false);

  const triggerCycle = async () => {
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

  const segmentCount = compact ? 14 : SEGMENT_COUNT;

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border bg-[#0a0a0c]/90 backdrop-blur-sm",
        meta.border,
      )}
    >
      <div
        className={cn(
          "pointer-events-none absolute inset-0 bg-gradient-to-r",
          meta.bg,
        )}
      />
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent",
        )}
      />

      <div
        className={cn(
          "relative flex flex-col gap-2.5",
          compact ? "px-3 py-2.5" : "gap-3 px-4 py-3 sm:flex-row sm:items-center sm:gap-5 sm:py-3.5",
        )}
      >
        <div
          className={cn(
            "flex min-w-0 items-center gap-2.5",
            !compact && "shrink-0 sm:w-44",
          )}
        >
          <div
            className={cn(
              "flex shrink-0 items-center justify-center rounded-lg border border-white/[0.06] bg-black/40",
              compact ? "size-7" : "size-9",
              mode === "running" && "border-emerald-500/20",
              mode === "sleeping" && "border-[#F6B317]/25",
              mode === "stopped" && "border-red-500/20",
            )}
          >
            <span
              className={cn(
                "size-2 rounded-full",
                meta.segment,
                mode === "running" && "animate-pulse-glow",
                mode === "sleeping" && "animate-agent-core-breathe",
                mode === "stopped" && "opacity-60",
              )}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[9px] font-bold tracking-[0.22em] text-zinc-500 uppercase">
              Lifecycle bus
            </p>
            <p
              className={cn(
                "font-heading font-semibold",
                compact ? "text-xs" : "text-sm",
                meta.text,
              )}
            >
              {meta.label}
            </p>
            {compact && (
              <p className="mt-0.5 line-clamp-1 text-[10px] text-zinc-500">
                {meta.sublabel}
              </p>
            )}
          </div>
        </div>

        <div
          className={cn(
            "flex items-end justify-center gap-[2px]",
            compact ? "px-0" : "flex-1 gap-[3px] px-1 sm:px-2",
          )}
          aria-hidden
        >
          {Array.from({ length: segmentCount }).map((_, i) => (
            <span
              key={i}
              className={cn(
                "agent-pulse-segment rounded-full",
                compact ? "h-2.5 w-[2px]" : "h-3 w-[3px] sm:h-3.5 sm:w-1",
                meta.segment,
                mode === "running" && "animate-agent-tick-chase",
                mode === "sleeping" && cn("animate-agent-tick-sleep", meta.glow),
                mode === "stopped" && cn("animate-agent-tick-stopped", meta.glow),
              )}
              style={{
                animationDelay:
                  mode === "running"
                    ? `${(i * 2.4) / segmentCount}s`
                    : mode === "sleeping"
                      ? `${i * 0.045}s`
                      : `${i * 0.06}s`,
              }}
            />
          ))}
        </div>

        <div
          className={cn(
            "flex shrink-0 flex-col gap-1.5",
            compact
              ? "sm:flex-row sm:items-center sm:justify-between"
              : "items-start gap-2 sm:w-48 sm:items-end",
          )}
        >
          {!compact && (
            <div className="text-left sm:text-right">
              <p className="text-[10px] leading-snug text-zinc-500">
                {mode === "running" ? runningSublabel : meta.sublabel}
              </p>
              {mode === "running" &&
                live.nextCycleIn != null &&
                live.nextCycleIn > 0 &&
                !live.inLongSleep && (
                <p className="mt-0.5 font-mono text-xs text-zinc-300">
                  Next run{" "}
                  <span className="font-semibold text-emerald-400">
                    {countdown.label}
                  </span>
                </p>
              )}
              {mode === "sleeping" && live.nextCycleIn != null && live.nextCycleIn > 0 && (
                <p className="mt-0.5 font-mono text-xs text-zinc-300">
                  Next burst{" "}
                  <span className={cn("font-semibold", meta.text)}>
                    {countdown.label}
                  </span>
                </p>
              )}
            </div>
          )}

          {compact && mode === "sleeping" && live.nextCycleIn != null && live.nextCycleIn > 0 && (
            <p className="font-mono text-[10px] text-zinc-400">
              Next burst{" "}
              <span className={cn("font-semibold", meta.text)}>
                {countdown.label}
              </span>
            </p>
          )}

          {mode === "sleeping" && agent.status === "ACTIVE" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={triggering}
              onClick={triggerCycle}
              className={cn(
                "gap-1.5 border-[#F6B317]/30 bg-[#F6B317]/10 font-semibold text-[#FFD970] hover:bg-[#F6B317]/15",
                compact
                  ? "h-6 px-2 text-[9px]"
                  : "h-7 px-2.5 text-[10px]",
              )}
            >
              {triggering ? (
                <Loader2 className={cn("animate-spin", compact ? "size-2.5" : "size-3")} />
              ) : (
                <Zap className={cn(compact ? "size-2.5" : "size-3")} />
              )}
              Run cycle now
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
