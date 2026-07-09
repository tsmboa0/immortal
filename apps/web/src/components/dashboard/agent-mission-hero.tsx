"use client";

import { useState } from "react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import {
  Copy,
  Cpu,
  Pause,
  Play,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { getEnabledCapabilities } from "@/lib/agent-capabilities";
import { Button } from "@/components/ui/button";
import {
  LiveDot,
  OpsCard,
  ProgressBar,
} from "@/components/dashboard/ops-ui";
import { StatusBadge, truncateKey } from "@/components/dashboard/status-badge";
import type { AgentOpsSnapshot } from "@/components/dashboard/ops-types";
import { cn } from "@/lib/utils";

interface AgentMissionHeroProps {
  ops: AgentOpsSnapshot;
  onTogglePause: (pause: boolean) => Promise<void>;
}

export function AgentMissionHero({
  ops,
  onTogglePause,
}: AgentMissionHeroProps) {
  const { agent, ops: live } = ops;
  const [copied, setCopied] = useState(false);
  const [pauseLoading, setPauseLoading] = useState(false);

  const copyWallet = async () => {
    await navigator.clipboard.writeText(agent.operatingPublicKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const togglePause = async () => {
    setPauseLoading(true);
    await onTogglePause(agent.status === "ACTIVE");
    setPauseLoading(false);
  };

  const isActive = agent.status === "ACTIVE";
  const enabledCaps = getEnabledCapabilities(agent.capabilities ?? {});

  const capIcon = (key: string) => {
    switch (key) {
      case "research":
        return Sparkles;
      case "marketplace":
        return Cpu;
      case "trader":
        return TrendingUp;
      case "workforce":
        return Users;
      default:
        return Sparkles;
    }
  };

  return (
    <OpsCard emphasis="hero" className="relative overflow-hidden">
      <div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-[#F6B317]/5 blur-3xl" />

      <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div
          className="flex min-w-0 flex-1 gap-3"
          data-tour="agent-overview-hero"
        >
          <div className="relative shrink-0">
            <AgentAvatar
              name={agent.name}
              profileImageUrl={agent.profileImageUrl}
              size="lg"
              className="rounded-xl ring-1 ring-[#F6B317]/30"
            />
            {isActive && (
              <LiveDot
                className={cn(
                  "absolute -bottom-0.5 -right-0.5 ring-2 ring-[#0c0c0e]",
                  live.state === "sleeping" && "!bg-[#FFD970] !animate-agent-core-breathe",
                  live.state === "dormant" && "!bg-red-400 !animate-none opacity-70",
                )}
              />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-lg font-bold text-white md:text-xl">
                {agent.name}
              </h2>
              <StatusBadge status={agent.status} className="scale-90" />
            </div>

            <p className="mt-1.5 text-[10px] font-semibold tracking-[0.18em] text-[#F6B317]/80 uppercase">
              Mission
            </p>
            <p className="mt-0.5 max-w-2xl text-sm leading-snug text-zinc-200">
              {agent.mission}
            </p>

            {enabledCaps.length > 0 && (
              <div className="mt-3">
                <p className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
                  Capabilities
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {enabledCaps.map(({ key, label }) => {
                    const Icon = capIcon(key);
                    return (
                      <span
                        key={key}
                        className="inline-flex items-center gap-1 rounded-full border border-[#F6B317]/20 bg-[#F6B317]/10 px-2 py-0.5 text-[11px] font-medium text-[#FFD970]"
                      >
                        <Icon className="size-3 shrink-0 opacity-80" />
                        {label}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-4 max-w-md">
              <p className="text-[10px] font-semibold tracking-wide text-zinc-500 uppercase">
                Current objective
              </p>
              <p className="mt-0.5 text-xs font-medium text-[#65D8FF]">
                {live.currentObjective}
              </p>
              <ProgressBar
                value={live.objectiveProgress}
                className="mt-2 h-1.5"
              />
              <div className="mt-1 flex gap-3 text-[11px] text-zinc-500">
                <span>{live.objectiveProgress}%</span>
                {live.objectiveEtaMinutes != null && (
                  <span>ETA ~{live.objectiveEtaMinutes}m</span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-row flex-wrap items-center gap-2 lg:w-52 lg:flex-col lg:items-stretch">
          <div className="flex flex-1 gap-3 rounded-lg border border-white/[0.08] bg-black/30 px-3 py-2 lg:flex-none">
            <div>
              <p className="text-[10px] text-zinc-500 uppercase">Uptime</p>
              <p className="font-heading text-base font-bold text-white">
                {live.uptimeHours}h
              </p>
            </div>
            <div className="border-l border-white/[0.06] pl-3">
              <p className="text-[10px] text-zinc-500 uppercase">Confidence</p>
              <p className="font-heading text-base font-bold text-[#FFD970]">
                {live.confidence}%
              </p>
            </div>
          </div>

          <div
            className="flex min-w-0 flex-1 flex-col gap-0.5 lg:flex-none"
            data-tour="agent-wallet"
          >
            <p className="text-[10px] font-medium text-zinc-500 uppercase">
              Agent operating wallet
            </p>
            <div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-black/30 px-2.5 py-1.5">
              <Wallet className="size-3.5 shrink-0 text-[#65D8FF]" />
              <span className="min-w-0 truncate font-mono text-[11px] text-zinc-300">
                {truncateKey(agent.operatingPublicKey, 10, 8)}
              </span>
            <button
              type="button"
              onClick={copyWallet}
              className="shrink-0 rounded p-0.5 text-zinc-500 hover:text-[#FFD970]"
              aria-label="Copy wallet"
            >
              <Copy className="size-3" />
            </button>
            {copied && (
              <span className="text-[10px] text-emerald-400">Copied</span>
            )}
            </div>
          </div>

          {isActive ? (
            <Button
              variant="outline"
              onClick={togglePause}
              disabled={pauseLoading}
              className="h-8 gap-1.5 px-3 text-xs border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
            >
              <Pause className="size-3.5" />
              Hibernate
            </Button>
          ) : (
            <Button
              variant="outline"
              data-tour="awaken-btn"
              onClick={togglePause}
              disabled={pauseLoading}
              className="h-8 gap-1.5 px-3 text-xs border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
            >
              <Play className="size-3.5" />
              Awaken
            </Button>
          )}
        </div>
      </div>
    </OpsCard>
  );
}
