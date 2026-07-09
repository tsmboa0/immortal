export interface AgentOpsSnapshot {
  agent: {
    id: string;
    name: string;
    mission: string;
    domain: string;
    mode: string;
    status: string;
    cyclesPerDay: number;
    longSleepLabel?: string;
    creditBalance: number;
    operatingPublicKey: string;
    profileImageUrl?: string | null;
    capabilities: Record<string, boolean>;
    lastCycleAt?: string | null;
    nextCycleAt?: string | null;
    burstRunsCompleted?: number;
    createdAt: string;
  };
  treasury: {
    current: string;
    currentAmount: number;
    operatingReserveCspr: number;
    spendCapPerActionCspr: number;
    todayPnl: number;
    todayIncome: number;
    marketplace: number;
    compute: number;
    humans: number;
    net: number;
  };
  fuel: {
    credits: number;
    estimatedRuntimeDays: number;
    autoTopUpEnabled: boolean;
    creditTopUpPercent: number;
    fillPercent: number;
  };
  ops: {
    state: "thinking" | "executing" | "sleeping" | "dormant" | "awaiting_funds";
    currentObjective: string;
    currentTask: string;
    objectiveProgress: number;
    objectiveStartedAt?: string | null;
    objectiveEtaMinutes?: number | null;
    uptimeHours: number;
    confidence: number;
    successRate: number;
    successfulExecutions: number;
    todayProfit: number;
    todayProfitChange: number;
    health: string;
    healthScore: number;
    nextCycleIn?: number | null;
    inLongSleep?: boolean;
    burstRunsCompleted?: number;
    burstRunTotal?: number;
    workCyclesPerDay: number;
    longSleepLabel?: string;
  };
  reasoning: { bullets: string[]; decision: string };
  timeline: Array<{ id: string; time: string; label: string; type: string }>;
  analytics: {
    labels: string[];
    treasuryGrowth: number[];
    dailyProfit: number[];
    cycleCompletion: number[];
  };
  workforce: { active: number; completed: number; avgCostCSPR: string };
  marketplace: { recommended: Array<{ id: string; name: string; category: string }> };
  events: Array<{
    id: string;
    type: string;
    summary: string;
    createdAt: string;
  }>;
}

export const STATE_LABELS: Record<
  AgentOpsSnapshot["ops"]["state"],
  string
> = {
  thinking: "Thinking",
  executing: "Executing",
  sleeping: "Sleeping",
  dormant: "Dormant",
  awaiting_funds: "Needs funding",
};
