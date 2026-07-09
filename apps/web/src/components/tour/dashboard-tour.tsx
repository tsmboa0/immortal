"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GuidedTour, type TourStep } from "@/components/tour/guided-tour";
import { getCasperExplorerTxUrl } from "@/lib/casper-explorer";
import {
  isDashboardTourCompleted,
  markDashboardTourCompleted,
} from "@/lib/tour-storage";

export interface DashboardTourPayload {
  agentName: string;
  registryTxHash?: string | null;
}

export type DashboardTourTrigger = "auto" | "manual";

interface DashboardTourProps {
  creatorId: string;
  payload: DashboardTourPayload | null;
  trigger: DashboardTourTrigger | null;
  ready: boolean;
  showTelegramStep: boolean;
  onDismiss: () => void;
}

function buildSteps(
  payload: DashboardTourPayload,
  options: { showTelegramStep: boolean },
): TourStep[] {
  const explorerUrl = payload.registryTxHash
    ? getCasperExplorerTxUrl(payload.registryTxHash)
    : null;

  const steps: TourStep[] = [
    {
      id: "welcome",
      modal: true,
      modalSize: "hero",
      title: "🎉 Congratulations!",
      subtitle: "Your first agent is now live on Casper",
      body: (
        <>
          <p>
            <span className="font-medium text-zinc-200">{payload.agentName}</span>{" "}
            {explorerUrl
              ? "is registered on-chain and ready to configure."
              : "is ready to configure on your dashboard."}
          </p>
          {explorerUrl && (
            <a
              href={explorerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-block text-sm font-semibold text-[#65D8FF] underline underline-offset-2 hover:text-[#65D8FF]/80"
            >
              View registration on explorer →
            </a>
          )}
          <p className="mt-3">
            Currently in <span className="text-zinc-200">Draft</span> — fund its
            wallet and <span className="text-emerald-300">Awaken</span> to
            start. The worker then cycles on autopilot, 24/7. This short tour
            covers the essentials.
          </p>
        </>
      ),
    },
    {
      id: "wallet",
      target: "agent-wallet",
      placement: "left",
      title: "Fund the operating wallet",
      body: (
        <>
          Copy this address and send testnet CSPR from a faucet or your wallet.
          This treasury powers on-chain actions and keeps your agent running.
        </>
      ),
    },
    {
      id: "awaken",
      target: "awaken-btn",
      placement: "left",
      title: "Awaken your agent",
      body: (
        <>
          Once funded, click <span className="text-emerald-300">Awaken</span> to
          activate autonomous cycles. The worker picks up within about a minute.
        </>
      ),
    },
    {
      id: "status",
      target: "agent-status",
      placement: "bottom",
      title: "Live status pulse",
      body: (
        <>
          After awakening, this indicator turns green and shows whether your
          agent is running, resting, or offline — plus its current task.
        </>
      ),
    },
    {
      id: "overview",
      target: "agent-overview-hero",
      placement: "bottom",
      title: "Agent overview",
      body: (
        <>
          Avatar, mission, capabilities, and current objective — the identity
          and command brief for this worker.
        </>
      ),
    },
    {
      id: "metrics",
      target: "metrics-grid",
      placement: "top",
      title: "Performance at a glance",
      body: (
        <>
          Today&apos;s PnL, objective progress, active task, and health — the
          four metrics that summarize how your agent is performing right now.
        </>
      ),
    },
    {
      id: "treasury",
      target: "treasury",
      placement: "top",
      title: "Treasury",
      body: (
        <>
          On-chain balance and daily spend. Use{" "}
          <span className="text-[#65D8FF]">View portfolio</span> to inspect
          holdings, or <span className="text-[#FFD970]">Withdraw</span> to sweep
          earnings to your wallet.
        </>
      ),
    },
    {
      id: "fuel",
      target: "ai-fuel",
      placement: "top",
      title: "AI fuel",
      body: (
        <>
          You start with <span className="text-zinc-200">1,000 credits</span>.
          With auto top-up enabled, your agent allocates a small share of profits
          to fund its own compute over time.
        </>
      ),
    },
    {
      id: "timeline",
      target: "execution-timeline",
      placement: "top",
      title: "Execution timeline",
      body: (
        <>
          A live log of cycles, trades, purchases, and other actions your agent
          performs autonomously.
        </>
      ),
    },
    {
      id: "reasoning",
      target: "reasoning",
      placement: "top",
      title: "Reasoning",
      body: (
        <>
          See how your agent evaluates options and what it intends to do next —
          useful for understanding autonomous decisions.
        </>
      ),
    },
    {
      id: "model",
      target: "operator-model",
      placement: "top",
      title: "Operator model",
      body: (
        <>
          Switch the AI model your agent uses for operator chat and reasoning
          previews. Pick from the built-in catalog, or import your own model
          with an API key via{" "}
          <span className="text-zinc-200">Others — custom model…</span>.
          <span className="mt-2 block text-zinc-400">
            We ship with a free Groq provider by default — expect heavy rate
            limits during peak usage.
          </span>
        </>
      ),
    },
    {
      id: "activity",
      target: "recent-activity",
      placement: "top",
      title: "Recent activity",
      body: (
        <>
          A scrollable feed of the latest events — treasury moves, workforce
          jobs, and system notifications.
        </>
      ),
    },
    {
      id: "chat",
      target: "chat-fab",
      placement: "left",
      title: "Operator chat",
      body: (
        <>
          Talk to your agent directly — check status, give instructions, or test
          responses without waiting for the next cycle.
          <span className="mt-2 block text-zinc-400">Try asking:</span>
          <ul className="mt-1.5 list-inside list-disc space-y-1 text-zinc-400">
            <li>Check my portfolio</li>
            <li>Swap CSPR → WUSDT, or WUSDT → CSPR</li>
            <li>Add liquidity to the CSPR/WUSDT pool</li>
            <li>Withdraw liquidity from CSPR/WUSDT</li>
            <li>Buy a skill from the marketplace via x402</li>
          </ul>
        </>
      ),
    },
    {
      id: "nav",
      target: "sidebar-nav",
      placement: "right",
      title: "Explore the platform",
      body: (
        <>
          <span className="text-zinc-200">Marketplace</span> for capabilities,{" "}
          <span className="text-zinc-200">Human Workforce</span> for bounties,{" "}
          <span className="text-zinc-200">Models</span> for AI settings, and{" "}
          <span className="text-zinc-200">Settings</span> for your account.
        </>
      ),
    },
  ];

  if (options.showTelegramStep) {
    steps.push({
      id: "telegram",
      target: "telegram-banner",
      placement: "bottom",
      title: "Link Telegram",
      body: (
        <>
          Connect Telegram to chat with your agent on the go, assign tasks, and
          get cycle updates. Tap <span className="text-[#65D8FF]">Link Telegram</span>{" "}
          — no need to visit Settings.
        </>
      ),
    });
  }

  return steps;
}

export function DashboardTour({
  creatorId,
  payload,
  trigger,
  ready,
  showTelegramStep,
  onDismiss,
}: DashboardTourProps) {
  const [active, setActive] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const startedSessionRef = useRef<string | null>(null);

  const sessionKey =
    payload && trigger
      ? `${trigger}:${payload.agentName}:${payload.registryTxHash ?? ""}:tg=${showTelegramStep}`
      : null;

  const steps = useMemo(
    () =>
      payload ? buildSteps(payload, { showTelegramStep }) : [],
    [payload?.agentName, payload?.registryTxHash, showTelegramStep],
  );

  useEffect(() => {
    if (!sessionKey) {
      startedSessionRef.current = null;
    }
  }, [sessionKey]);

  useEffect(() => {
    if (!payload || !trigger || !ready || !sessionKey) return;

    if (trigger === "auto" && isDashboardTourCompleted(creatorId)) {
      onDismiss();
      return;
    }

    // Ops polling re-renders the dashboard — don't restart mid-tour.
    if (startedSessionRef.current === sessionKey) return;

    startedSessionRef.current = sessionKey;
    setStepIndex(0);
    setActive(true);
  }, [creatorId, trigger, ready, onDismiss, sessionKey]);

  const finish = useCallback(() => {
    if (trigger === "auto") {
      markDashboardTourCompleted(creatorId);
    }
    setActive(false);
    startedSessionRef.current = null;
    onDismiss();
  }, [creatorId, onDismiss, trigger]);

  if (!active || !payload || steps.length === 0) return null;

  return (
    <GuidedTour
      steps={steps}
      stepIndex={stepIndex}
      onStepChange={setStepIndex}
      onComplete={finish}
      onSkip={finish}
      finishLabel="Got it"
    />
  );
}
