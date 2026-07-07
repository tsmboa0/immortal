import { prisma, type Agent } from "@immortal/db";
import type { Opportunity } from "@immortal/opportunity-engine";
import {
  fetchAgentPortfolio,
  parseCsprHuman,
  type AgentPortfolio,
} from "@immortal/agent-tools";

export type DefiActionKind = "rebalance_scspr" | "add_lp" | "snipe" | "any";

export interface DefiCyclePlan {
  preferredAction: DefiActionKind;
  directive: string;
  reorderedOpportunities: Opportunity[];
  scsprSharePct: number;
  recentActions: DefiActionKind[];
  lpPair?: { tokenA: string; tokenB: string };
  snipeToken?: string;
}

const SCSPR_TARGET_BY_MODE: Record<string, number> = {
  AGGRESSIVE: 60,
  MODERATE: 45,
  CONSERVATIVE: 30,
};

function classifyToolAction(tool: string, payload: Record<string, unknown>): DefiActionKind {
  const normalized = tool.toLowerCase();
  const args = (payload.args as Record<string, unknown> | undefined) ?? {};
  const summary = String(payload.summary ?? payload.resultPreview ?? "").toLowerCase();

  if (
    normalized.includes("add_liquidity") ||
    normalized === "deterministic_add_lp" ||
    /add.?liquidity|\blp add\b/.test(summary)
  ) {
    return "add_lp";
  }

  if (
    normalized.includes("snipe") ||
    normalized === "deterministic_snipe" ||
    /\bsnipe\b/.test(summary)
  ) {
    return "snipe";
  }

  const tokenIn = String(args.token_in ?? args.tokenIn ?? "").toUpperCase();
  const tokenOut = String(args.token_out ?? args.tokenOut ?? "").toUpperCase();

  if (
    (tokenIn === "CSPR" && tokenOut === "SCSPR") ||
    normalized === "deterministic_rebalance" ||
    (/cspr/.test(summary) && /scspr/.test(summary) && /swap|rebalance/.test(summary))
  ) {
    return "rebalance_scspr";
  }

  if (tokenIn === "CSPR" && tokenOut && tokenOut !== "SCSPR") {
    return "snipe";
  }

  return "any";
}

function countConsecutiveScsprSwaps(recent: DefiActionKind[]): number {
  let count = 0;
  for (const action of recent) {
    if (action === "rebalance_scspr") count += 1;
    else if (action !== "any") break;
  }
  return count;
}

export async function getRecentDefiActions(
  agentId: string,
  limit = 6,
): Promise<DefiActionKind[]> {
  const events = await prisma.agentEvent.findMany({
    where: { agentId, type: "ACTION_EXECUTED" },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { payload: true },
  });

  return events.map((e) => {
    const payload = (e.payload ?? {}) as Record<string, unknown>;
    const tool = String(payload.tool ?? "");
    return classifyToolAction(tool, payload);
  });
}

function portfolioScsprShare(portfolio: AgentPortfolio): number {
  const cspr = parseCsprHuman(
    portfolio.nativeCspr.balanceHuman ?? portfolio.nativeCspr.balance ?? "0",
  );
  const scsprRow = portfolio.tokens.find(
    (t) => t.symbol.toUpperCase() === "SCSPR",
  );
  const scspr = parseCsprHuman(scsprRow?.balanceHuman ?? scsprRow?.balance ?? "0");
  const total = cspr + scspr;
  if (total <= 0) return 0;
  return (scspr / total) * 100;
}

function extractLpPair(opportunities: Opportunity[]): { tokenA: string; tokenB: string } | undefined {
  for (const opp of opportunities) {
    const pair = opp.payload?.pair as Record<string, unknown> | undefined;
    if (pair?.token0 && pair?.token1) {
      return {
        tokenA: String(pair.token0),
        tokenB: String(pair.token1),
      };
    }
    const pairs = opp.payload?.pairs as Array<Record<string, unknown>> | undefined;
    const first = pairs?.[0];
    if (first?.token0 && first?.token1) {
      return {
        tokenA: String(first.token0),
        tokenB: String(first.token1),
      };
    }
  }
  return { tokenA: "CSPR", tokenB: "sCSPR" };
}

function extractSnipeToken(opportunities: Opportunity[]): string | undefined {
  for (const opp of opportunities) {
    if (!/launch|snipe|memecoin|non-core/i.test(`${opp.title} ${opp.description}`)) {
      continue;
    }
    const tokens = opp.payload?.tokens as Array<{ symbol?: string }> | undefined;
    const symbol = tokens?.[0]?.symbol;
    if (symbol) return symbol;
  }
  return undefined;
}

function pickPreferredAction(params: {
  mode: string;
  recentActions: DefiActionKind[];
  scsprSharePct: number;
  opportunities: Opportunity[];
}): DefiActionKind {
  const mode = params.mode.toUpperCase();
  const target = SCSPR_TARGET_BY_MODE[mode] ?? SCSPR_TARGET_BY_MODE.MODERATE!;
  const scsprStreak = countConsecutiveScsprSwaps(params.recentActions);

  const hasLp = params.opportunities.some((o) => /lp pool|liquidity pool/i.test(o.title));
  const hasSnipe = params.opportunities.some((o) =>
    /launch|snipe|memecoin|non-core token/i.test(`${o.title} ${o.description}`),
  );

  if (scsprStreak >= 2 && hasLp && params.scsprSharePct >= target - 15) {
    return "add_lp";
  }

  if (
    scsprStreak >= 2 &&
    hasSnipe &&
    mode !== "CONSERVATIVE" &&
    params.scsprSharePct >= target - 20
  ) {
    return "snipe";
  }

  if (params.scsprSharePct < target) {
    return "rebalance_scspr";
  }

  if (hasLp) return "add_lp";
  if (hasSnipe && mode !== "CONSERVATIVE") return "snipe";
  return "rebalance_scspr";
}

function biasOpportunities(
  opportunities: Opportunity[],
  preferred: DefiActionKind,
  recentActions: DefiActionKind[],
): Opportunity[] {
  const scsprStreak = countConsecutiveScsprSwaps(recentActions);

  return [...opportunities]
    .map((o) => {
      let confidence = o.confidence;
      const title = `${o.title} ${o.description}`.toLowerCase();

      if (preferred === "add_lp" && /lp pool|liquidity pool/.test(title)) {
        confidence += 0.1;
      }
      if (preferred === "snipe" && /launch|snipe|memecoin|non-core/.test(title)) {
        confidence += 0.08;
      }
      if (preferred === "rebalance_scspr" && /scspr|liquid staking/.test(title)) {
        confidence += 0.05;
      }

      if (scsprStreak >= 2 && /scspr|liquid staking/.test(title)) {
        confidence -= 0.08;
      }

      return { ...o, confidence: Math.min(0.95, Math.max(0.4, confidence)) };
    })
    .sort((a, b) => b.confidence - a.confidence);
}

function buildDirective(
  preferred: DefiActionKind,
  plan: {
    scsprSharePct: number;
    lpPair?: { tokenA: string; tokenB: string };
    snipeToken?: string;
    recentActions: DefiActionKind[];
  },
): string {
  const streak = plan.recentActions.filter((a) => a === "rebalance_scspr").length;

  switch (preferred) {
    case "add_lp":
      return [
        `Cycle directive: ADD LIQUIDITY this cycle (sCSPR allocation ~${plan.scsprSharePct.toFixed(0)}% — adequate for LP).`,
        plan.lpPair
          ? `Use agent_execute_add_liquidity with ${plan.lpPair.tokenA}/${plan.lpPair.tokenB}.`
          : "Use agent_execute_add_liquidity on an sCSPR pool from the scan.",
        streak >= 2
          ? `Last ${streak} actions were CSPR→sCSPR — rotate to LP now.`
          : "",
      ]
        .filter(Boolean)
        .join(" ");

    case "snipe":
      return [
        "Cycle directive: SNIPE a small testnet memecoin this cycle (tight size cap).",
        plan.snipeToken
          ? `Use agent_execute_snipe with token_out "${plan.snipeToken}".`
          : "Pick a non-core token from scan_opportunities / get_tokens, then agent_execute_snipe.",
        "Do not repeat CSPR→sCSPR if already done last cycle.",
      ].join(" ");

    case "rebalance_scspr":
    default:
      return [
        `Cycle directive: REBALANCE toward sCSPR (current allocation ~${plan.scsprSharePct.toFixed(0)}%).`,
        "Use agent_execute_swap CSPR → sCSPR unless price impact > 5%.",
      ].join(" ");
  }
}

export async function buildDefiCyclePlan(
  agent: Agent,
  opportunities: Opportunity[],
): Promise<DefiCyclePlan | null> {
  if (agent.domain !== "DEFI") return null;

  const [portfolio, recentActions] = await Promise.all([
    fetchAgentPortfolio(agent.operatingPublicKey),
    getRecentDefiActions(agent.id),
  ]);

  const scsprSharePct = portfolioScsprShare(portfolio);
  const preferredAction = pickPreferredAction({
    mode: agent.mode,
    recentActions,
    scsprSharePct,
    opportunities,
  });

  const reorderedOpportunities = biasOpportunities(
    opportunities,
    preferredAction,
    recentActions,
  );

  const lpPair = extractLpPair(reorderedOpportunities);
  const snipeToken = extractSnipeToken(reorderedOpportunities);

  return {
    preferredAction,
    directive: buildDirective(preferredAction, {
      scsprSharePct,
      lpPair,
      snipeToken,
      recentActions,
    }),
    reorderedOpportunities,
    scsprSharePct,
    recentActions,
    lpPair,
    snipeToken,
  };
}
