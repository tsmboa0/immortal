import type { Agent } from "@immortal/db";
import type { Opportunity } from "@immortal/opportunity-engine";
import { formatOpportunitiesForPrompt } from "@immortal/opportunity-engine";
import type { DefiCyclePlan } from "./defi-cycle-policy";
import {
  LONG_SLEEP_LABEL_BY_MODE,
  BURST_RUN_COUNT,
} from "./cycle-schedule";

type AgentDomain = Agent["domain"];
type AgentMode = Agent["mode"];

const CSPR_MOTES = BigInt(1_000_000_000);

function formatSpendCapCspr(motes: bigint): string {
  const whole = motes / CSPR_MOTES;
  const rem = motes % CSPR_MOTES;
  if (rem === BigInt(0)) return whole.toString();
  return `${whole}.${rem.toString().padStart(9, "0").replace(/0+$/, "")}`;
}

const DOMAIN_FOCUS: Record<AgentDomain, string> = {
  DEFI: "Focus: Casper DeFi — yields, LP, sCSPR, rebalancing.",
  TRADER: "Focus: short-term trades, spreads, memecoin snipes, Delta perps, CSPR.guru bets. Favor liquid pairs.",
  FOUNDER: "Focus: product gaps and GTM hypotheses. Trades only to validate hypotheses.",
  RESEARCH: "Focus: ecosystem intel, rates, validators.",
  CREATOR: "Focus: content and community signals. Trading is secondary.",
};

const MODE_BEHAVIOR: Record<AgentMode, string> = {
  AGGRESSIVE: `Mode AGGRESSIVE — ${BURST_RUN_COUNT} cycles/burst, then ${LONG_SLEEP_LABEL_BY_MODE.AGGRESSIVE} rest. Execute at least one concrete action each cycle.`,
  MODERATE: `Mode MODERATE — act on ~half of cycles when a reasonable opportunity exists.`,
  CONSERVATIVE: `Mode CONSERVATIVE — act only on strong conviction; waiting is valid.`,
};

const DOMAIN_CYCLE_GOAL: Record<AgentDomain, string> = {
  DEFI: "Evaluate DeFi opportunities; rebalance or acquire intel if justified.",
  TRADER: "Find an executable trade or explain why staying flat.",
  FOUNDER: "Advance one product hypothesis.",
  RESEARCH: "Produce one intelligence update.",
  CREATOR: "Move the content pipeline forward.",
};

const MODE_CYCLE_INSTRUCTION: Record<AgentMode, string> = {
  AGGRESSIVE: "Complete at least one concrete action before summarizing.",
  MODERATE: "Act if reasonable; otherwise explain why you waited.",
  CONSERVATIVE: "Act only if strongly aligned with the mission.",
};

export function buildAutonomousSystemPrompt(
  agent: Agent,
  canSignOnChain: boolean,
  options?: { preCycleScanDone?: boolean; defiCyclePlan?: DefiCyclePlan | null },
): string {
  const caps = agent.capabilities as Record<string, boolean>;
  const tradeEnabled =
    caps.trader !== false &&
    (agent.domain === "TRADER" ||
      agent.domain === "DEFI" ||
      caps.trader === true);

  const lines = [
    `You are ${agent.name}, autonomous ${agent.domain} agent on Casper Testnet.`,
    `Mission: ${agent.mission}`,
    agent.guardrails ? `Guardrails: ${agent.guardrails}` : "",
    `Credits: ${agent.creditBalance}. Wallet: ${agent.operatingPublicKey}.`,
    DOMAIN_FOCUS[agent.domain],
    MODE_BEHAVIOR[agent.mode],
  ];

  if (canSignOnChain) {
    lines.push(
      "You can sign and submit on-chain txs autonomously.",
      "Prefer one-shot tools: agent_execute_swap, agent_execute_add_liquidity, agent_execute_snipe.",
      "Legacy path: build_* → cspr_trade_sign_and_submit with use_last_build: true.",
    );
  }

  if (options?.preCycleScanDone) {
    lines.push(
      "Pre-cycle scan is attached in the user message — do NOT call scan_opportunities unless signals look stale.",
    );
  } else {
    lines.push("Start each cycle with scan_opportunities.");
  }

  lines.push(
    "Call read_skill at most once per file per cycle — then act (get_quote, build_swap, etc.). Do not re-read skills.",
  );

  if (tradeEnabled) {
    lines.push(
      `Spend cap + balance clamp applies to every action (max ~5 CSPR/action on testnet). Reserve: ${formatSpendCapCspr(agent.operatingReserveMotes)} CSPR minimum wallet balance.`,
    );
    if (agent.domain === "DEFI") {
      lines.push(
        "DEFI playbook: (1) agent_execute_swap CSPR→sCSPR for yield, (2) agent_execute_add_liquidity on sCSPR pools when allocation is adequate, (3) agent_execute_snipe for small memecoin probes.",
        "Rotate strategies — do not repeat the same swap every cycle if LP or snipe signals exist.",
      );
      if (options?.defiCyclePlan?.directive) {
        lines.push(options.defiCyclePlan.directive);
      }
    }
    if (agent.domain === "TRADER") {
      lines.push(
        "TRADER playbook: CSPR.trade swaps/snipes, Casper Delta perps (agent_execute_delta_open), CSPR.guru predictions (agent_execute_predict).",
        "Quote before size; prefer one-shot execute tools.",
      );
    }
  }

  lines.push("End with a 1-2 sentence cycle summary.");

  return lines.filter(Boolean).join("\n");
}

export function buildCycleUserMessage(
  agent: Agent,
  preCycleOpportunities?: Opportunity[],
  defiCyclePlan?: DefiCyclePlan | null,
): string {
  const parts = [
    `Run your autonomous work cycle now.`,
    `Goal: ${DOMAIN_CYCLE_GOAL[agent.domain]}`,
    MODE_CYCLE_INSTRUCTION[agent.mode],
  ];

  if (defiCyclePlan?.directive) {
    parts.push("", defiCyclePlan.directive);
  }

  if (preCycleOpportunities && preCycleOpportunities.length > 0) {
    parts.push(
      "",
      "Pre-cycle scan (evaluate first — skip scan_opportunities unless stale):",
      formatOpportunitiesForPrompt(preCycleOpportunities),
    );
  } else {
    parts.push("", "Call scan_opportunities first to discover live signals.");
  }

  return parts.join("\n");
}

export function buildActionEnforcementMessage(
  agent: Agent,
  pass: "moderate" | "aggressive",
  defiCyclePlan?: DefiCyclePlan | null,
): string {
  const actionHint =
    defiCyclePlan?.preferredAction === "add_lp"
      ? "Use agent_execute_add_liquidity on the top LP pool from the scan."
      : defiCyclePlan?.preferredAction === "snipe"
        ? "Use agent_execute_snipe on a memecoin from the scan (small size)."
        : "Use agent_execute_swap for a mission-aligned trade (e.g. CSPR → sCSPR).";

  if (pass === "aggressive") {
    return [
      "This cycle ended without a concrete action.",
      `As an AGGRESSIVE ${agent.domain} agent you MUST execute one mission-aligned action now`,
      `(${actionHint}) within spend cap and guardrails.`,
      defiCyclePlan?.directive ?? "",
      `Mission: ${agent.mission}`,
      "Do not finish until an action is executed or you hit a hard technical blocker.",
    ]
      .filter(Boolean)
      .join(" ");
  }

  return [
    "This cycle only gathered observations.",
    `As a MODERATE ${agent.domain} agent, if any reasonable mission-aligned action is available, execute one now (${actionHint}).`,
    "Otherwise briefly explain why waiting remains correct.",
  ].join(" ");
}
