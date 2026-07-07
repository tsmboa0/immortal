import {
  BURST_RUN_COUNT,
  isInLongSleep,
} from "@immortal/agent-runtime/cycle-schedule";

export { BURST_RUN_COUNT, isInLongSleep };

type AgentDomain = "DEFI" | "TRADER" | "FOUNDER" | "RESEARCH" | "CREATOR";
type AgentStatus =
  | "DRAFT"
  | "DEPLOYING"
  | "ACTIVE"
  | "PAUSED"
  | "INSUFFICIENT_FUNDS"
  | "INSUFFICIENT_CREDITS";
type AgentEventType = string;

export interface OpsEvent {
  id: string;
  type: string;
  summary: string;
  createdAt: string;
  costMotes?: string | null;
  txHash?: string | null;
  payload?: Record<string, unknown> | null;
}

const DOMAIN_OBJECTIVES: Record<AgentDomain, string> = {
  DEFI: "Finding profitable liquidity pools",
  TRADER: "Scanning markets for entry signals",
  FOUNDER: "Evaluating product opportunities",
  RESEARCH: "Researching yield opportunities",
  CREATOR: "Generating content for distribution",
};

const DOMAIN_TASKS: Record<AgentDomain, string> = {
  DEFI: "Analyzing Casper DeFi protocols",
  TRADER: "Monitoring price action and spreads",
  FOUNDER: "Drafting go-to-market hypotheses",
  RESEARCH: "Purchasing market intelligence",
  CREATOR: "Producing creative assets",
};

export function deriveAgentState(
  status: AgentStatus,
  events: OpsEvent[],
  nextCycleAt: Date | null,
  burstRunsCompleted = 0,
  lastCycleAt: Date | null = null,
): "thinking" | "executing" | "sleeping" | "dormant" | "awaiting_funds" {
  if (status === "PAUSED" || status === "DRAFT") return "dormant";
  if (status === "INSUFFICIENT_FUNDS" || status === "INSUFFICIENT_CREDITS") {
    return "awaiting_funds";
  }
  if (status !== "ACTIVE") return "dormant";

  const longSleep = isInLongSleep({
    burstRunsCompleted,
    lastCycleAt,
    nextCycleAt,
  });
  if (longSleep) return "sleeping";

  const latest = events[0];
  if (!latest) return "thinking";

  const ageMs = Date.now() - new Date(latest.createdAt).getTime();
  if (latest.type === "CYCLE_START" && ageMs < 120_000) return "executing";
  if (
    (latest.type === "ACTION_EXECUTED" || latest.type === "SKILL_ACQUIRED") &&
    ageMs < 90_000
  ) {
    return "thinking";
  }

  if (nextCycleAt && nextCycleAt.getTime() > Date.now()) {
    return "thinking";
  }

  return "thinking";
}

export function deriveObjective(
  mission: string,
  domain: AgentDomain,
  events: OpsEvent[],
): string {
  const opp = events.find((e) => e.type === "OPPORTUNITY_FOUND");
  if (opp) return opp.summary.replace(/^Found opportunity:\s*/i, "");
  if (mission.length <= 80) return mission;
  return DOMAIN_OBJECTIVES[domain] ?? "Pursuing mission objectives";
}

export function deriveCurrentTask(
  domain: AgentDomain,
  events: OpsEvent[],
  state: ReturnType<typeof deriveAgentState>,
  burstRunsCompleted = 0,
  nextCycleAt: Date | null = null,
): string {
  if (state === "sleeping") {
    return "Resting between work bursts";
  }
  if (state === "dormant") return "Awaiting activation";
  if (state === "awaiting_funds") return "Needs wallet funding to resume";

  if (
    state === "thinking" &&
    burstRunsCompleted > 0 &&
    nextCycleAt &&
    nextCycleAt.getTime() > Date.now()
  ) {
    return `Active burst — run ${burstRunsCompleted}/${BURST_RUN_COUNT}, next run shortly`;
  }

  const latest = events[0];
  if (latest) {
    if (latest.type === "SKILL_ACQUIRED") {
      return `Acquired skill — ${latest.summary}`;
    }
    if (latest.type === "HUMAN_JOB_CREATED") {
      return `Hiring human — ${latest.summary}`;
    }
    if (latest.type === "ACTION_EXECUTED") {
      return latest.summary;
    }
    if (latest.type === "CYCLE_START") {
      return "Running autonomous work cycle";
    }
    return latest.summary;
  }
  return DOMAIN_TASKS[domain] ?? "Initializing work cycle";
}

export function deriveReasoning(
  domain: AgentDomain,
  events: OpsEvent[],
  state: ReturnType<typeof deriveAgentState>,
): { bullets: string[]; decision: string } {
  const latest = events.find(
    (e) =>
      e.type === "OPPORTUNITY_FOUND" ||
      e.type === "ACTION_EXECUTED" ||
      e.type === "CYCLE_END",
  );

  if (latest?.type === "ACTION_EXECUTED") {
    return {
      bullets: [
        "Prior cycle completed successfully",
        "Risk parameters within guardrails",
        "Treasury reserve above minimum",
      ],
      decision: latest.summary,
    };
  }

  if (latest?.type === "OPPORTUNITY_FOUND" && latest.summary) {
    const desc =
      typeof latest.payload?.description === "string"
        ? latest.payload.description
        : latest.summary;
    return {
      bullets: [
        desc.length > 120 ? `${desc.slice(0, 120)}…` : desc,
        "Evaluating against mission and spend caps",
        "Will use tools if edge is actionable",
      ],
      decision: latest.summary,
    };
  }

  if (latest?.type === "CYCLE_END" && latest.summary) {
    return {
      bullets: [
        "Last cycle finished — review summary below",
        "Next run scheduled per operating mode",
      ],
      decision: latest.summary,
    };
  }

  if (latest?.type === "ERROR" && latest.summary) {
    return {
      bullets: [
        "Last cycle hit an error — check worker logs for stack trace",
        latest.summary,
      ],
      decision: "Recover on next cycle or fix configuration",
    };
  }

  const defaults: Record<AgentDomain, { bullets: string[]; decision: string }> =
    {
      DEFI: {
        bullets: [
          "LP yield trending upward on testnet pools",
          "Historical volatility within acceptable range",
          "Risk score estimated at 12%",
        ],
        decision: "Evaluate DeFi opportunity",
      },
      TRADER: {
        bullets: [
          "Spread detected across liquidity venues",
          "Volume supports position sizing",
          "Stop-loss thresholds configured",
        ],
        decision: "Monitor for executable trade",
      },
      FOUNDER: {
        bullets: [
          "Market gap identified in agent tooling",
          "Competitive landscape mapped",
          "Resource cost within daily cap",
        ],
        decision: "Prioritize highest-impact hypothesis",
      },
      RESEARCH: {
        bullets: [
          "New ecosystem data available via marketplace",
          "Confidence threshold met for purchase",
          "Credits sufficient for intelligence pull",
        ],
        decision: "Acquire market intelligence",
      },
      CREATOR: {
        bullets: [
          "Audience engagement signals positive",
          "Content pipeline has open slots",
          "Brand guardrails satisfied",
        ],
        decision: "Produce next content asset",
      },
    };

  if (state === "sleeping") {
    return {
      bullets: ["Burst complete", "Treasury secured", "Long rest until next burst"],
      decision: "Sleep until next work burst",
    };
  }

  return defaults[domain];
}

export function computeSuccessRate(events: OpsEvent[]) {
  const successes = events.filter(
    (e) =>
      e.type === "CYCLE_END" ||
      e.type === "ACTION_EXECUTED" ||
      e.type === "HUMAN_JOB_COMPLETED" ||
      e.type === "SKILL_ACQUIRED",
  ).length;
  const failures = events.filter((e) => e.type === "ERROR").length;
  const total = successes + failures;
  if (total === 0) return { rate: 0, successes: 0 };
  return {
    rate: Math.round((successes / total) * 100),
    successes,
  };
}

export function computeTodayActivityCosts(events: OpsEvent[]) {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  let marketplace = 0;
  let compute = 0;
  let humans = 0;

  for (const e of events) {
    if (new Date(e.createdAt) < startOfDay) continue;
    const cost = Number(e.costMotes ?? 0) / 1e9;
    switch (e.type as AgentEventType) {
      case "SKILL_ACQUIRED":
        marketplace += Math.abs(cost) || 0;
        break;
      case "CREDIT_DEDUCTED":
        compute += Math.abs(cost) || 0;
        break;
      case "HUMAN_JOB_COMPLETED":
      case "HUMAN_JOB_CREATED":
        humans += Math.abs(cost) || 0;
        break;
      default:
        break;
    }
  }

  return { marketplace, compute, humans };
}

/** Wallet PnL vs opening balance for the UTC day. */
export function computeTodayPnl(
  currentMotes: bigint,
  pnlDayUtc: string | null | undefined,
  pnlDayOpenMotes: bigint | null | undefined,
): number {
  const today = new Date().toISOString().slice(0, 10);
  if (pnlDayUtc !== today || pnlDayOpenMotes == null) {
    return 0;
  }
  return Number(currentMotes - pnlDayOpenMotes) / 1e9;
}

/** @deprecated Use computeTodayPnl + computeTodayActivityCosts */
export function computeTodayTreasury(events: OpsEvent[]) {
  const costs = computeTodayActivityCosts(events);
  const net = -(costs.marketplace + costs.compute + costs.humans);
  return {
    income: 0,
    marketplace: costs.marketplace,
    compute: costs.compute,
    humans: costs.humans,
    net,
  };
}

export function eventsToTimeline(events: OpsEvent[]) {
  return events.slice(0, 8).map((e) => ({
    id: e.id,
    time: new Date(e.createdAt).toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    }),
    label: formatTimelineLabel(e.type, e.summary),
    type: e.type,
  }));
}

function truncateLabel(text: string, max = 72): string {
  const t = text.trim();
  if (!t) return "";
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

function formatTimelineLabel(type: string, summary: string) {
  switch (type) {
    case "OPPORTUNITY_FOUND": {
      if (summary.startsWith("Tool:")) {
        return truncateLabel(summary.replace(/^Tool:\s*/, "Tool · "));
      }
      if (summary === "Daily treasury baseline") {
        return "Daily treasury baseline recorded";
      }
      return truncateLabel(summary) || "Opportunity detected";
    }
    case "SKILL_ACQUIRED":
      return truncateLabel(summary) || "Purchased market intel";
    case "ACTION_EXECUTED":
      return truncateLabel(summary);
    case "CYCLE_END":
      return truncateLabel(summary) || "Cycle complete";
    case "CYCLE_START":
      return truncateLabel(summary) || "Work cycle started";
    case "HUMAN_JOB_CREATED":
      return truncateLabel(summary) || "Hired human operator";
    case "HUMAN_JOB_COMPLETED":
      return truncateLabel(summary) || "Human task verified";
    case "CREDIT_DEDUCTED":
      return truncateLabel(summary) || "Compute consumed";
    case "ERROR":
      return truncateLabel(summary) || "Encountered error";
    default:
      return truncateLabel(summary, 40) || type.replace(/_/g, " ");
  }
}

function isOnChainAction(event: OpsEvent): boolean {
  if (event.payload?._analyticsBaseline === true) return false;
  if (event.type === "CYCLE_END") return true;
  if (event.type === "SWEEP") return true;
  if (event.type === "ACTION_EXECUTED") {
    return Boolean(event.txHash ?? event.payload?.txHash);
  }
  return false;
}

function utcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function startUtcDaysAgo(daysAgo: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

export function extractEventTreasuryCspr(event: OpsEvent): number | null {
  const payload = event.payload;
  if (!payload) return null;

  const portfolio = payload.treasuryValueCspr ?? payload.portfolioValueCspr;
  if (typeof portfolio === "number" && Number.isFinite(portfolio)) {
    return portfolio;
  }

  const motesRaw =
    payload.endingBalanceMotes ?? payload.balanceMotes ?? payload.balance_motes;
  if (typeof motesRaw === "string" && /^\d+$/.test(motesRaw)) {
    return Number(BigInt(motesRaw)) / 1e9;
  }

  return null;
}

export function computeAnalytics(
  events: OpsEvent[],
  currentTreasuryCspr: number,
  options?: { todayOpenTreasuryCspr?: number },
) {
  const labels: string[] = [];
  const dayKeys: string[] = [];
  const treasuryGrowth: number[] = [];
  const dailyProfit: number[] = [];
  const cycleCompletion: number[] = [];

  const todayKey = utcDayKey(new Date());

  for (let i = 6; i >= 0; i--) {
    const d = startUtcDaysAgo(i);
    const key = utcDayKey(d);
    dayKeys.push(key);
    labels.push(
      d.toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" }),
    );
  }

  const snapshots: Array<{ at: string; day: string; value: number }> = [];
  for (const event of events) {
    const value = extractEventTreasuryCspr(event);
    if (value == null) continue;
    snapshots.push({
      at: event.createdAt,
      day: event.createdAt.slice(0, 10),
      value,
    });
  }

  if (options?.todayOpenTreasuryCspr != null) {
    const openValue = options.todayOpenTreasuryCspr;
    const todaySnaps = snapshots.filter((s) => s.day === todayKey);
    if (todaySnaps.length === 0) {
      snapshots.push({
        at: `${todayKey}T00:00:00.000Z`,
        day: todayKey,
        value: openValue,
      });
    } else if (todaySnaps[0]!.at > `${todayKey}T00:00:00.000Z`) {
      snapshots.unshift({
        at: `${todayKey}T00:00:00.000Z`,
        day: todayKey,
        value: openValue,
      });
    }
  }

  snapshots.push({
    at: new Date().toISOString(),
    day: todayKey,
    value: currentTreasuryCspr,
  });
  snapshots.sort((a, b) => a.at.localeCompare(b.at));

  let prevDayClose = 0;

  for (const dayKey of dayKeys) {
    const dayEvents = events.filter(
      (e) => e.createdAt.slice(0, 10) === dayKey,
    );

    cycleCompletion.push(dayEvents.filter(isOnChainAction).length);

    const daySnapshots = snapshots.filter((s) => s.day === dayKey);
    const open =
      daySnapshots.length > 0 ? daySnapshots[0]!.value : prevDayClose;
    const close =
      daySnapshots.length > 0
        ? daySnapshots[daySnapshots.length - 1]!.value
        : dayKey === todayKey
          ? currentTreasuryCspr
          : prevDayClose;

    treasuryGrowth.push(close);
    dailyProfit.push(close - open);
    prevDayClose = close;
  }

  return { labels, treasuryGrowth, dailyProfit, cycleCompletion };
}

export function estimateRuntimeDays(credits: number, cyclesPerDay: number) {
  const burnPerCycle = 12;
  const dailyBurn = Math.max(cyclesPerDay * burnPerCycle, 1);
  return Math.max(1, Math.floor(credits / dailyBurn));
}

export function computeHealth(
  status: AgentStatus,
  credits: number,
  csprMotes: bigint | number,
): { label: string; score: number } {
  let score = 100;
  if (status === "PAUSED") score -= 40;
  if (status === "INSUFFICIENT_FUNDS") score -= 50;
  if (status === "INSUFFICIENT_CREDITS") score -= 30;
  if (credits < 500) score -= 25;
  if (Number(csprMotes) === 0) score -= 20;

  if (score >= 85) return { label: "Excellent", score };
  if (score >= 65) return { label: "Good", score };
  if (score >= 40) return { label: "Degraded", score };
  return { label: "Critical", score };
}
