import { prisma, DEFAULT_SPEND_CAP_PER_ACTION_CSPR } from "@immortal/db";
import { getCreatorSession } from "@/lib/session";
import {
  BURST_RUN_COUNT,
  computeAnalytics,
  computeHealth,
  computeSuccessRate,
  computeTodayActivityCosts,
  computeTodayPnl,
  deriveAgentState,
  deriveCurrentTask,
  deriveObjective,
  deriveReasoning,
  estimateRuntimeDays,
  eventsToTimeline,
  extractEventTreasuryCspr,
  isInLongSleep,
} from "@/lib/agent-ops";
import {
  estimateCyclesPerDay,
  LONG_SLEEP_LABEL_BY_MODE,
} from "@immortal/agent-runtime/cycle-schedule";
import { parseAgentCapabilities } from "@/lib/agent-capabilities";
import { normalizeCasperPublicKey } from "@/lib/casper-keys";
import {
  fetchTreasurySnapshotCspr,
  treasurySnapshotPayload,
} from "@immortal/agent-tools";
import {
  fetchAccountBalanceMotes,
  formatCsprFromMotes,
  motesToCspr,
} from "@/lib/casper-balance";

function analyticsWindowStart(): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 6);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function serializeOpsEvent(e: {
  id: string;
  type: string;
  summary: string;
  createdAt: Date;
  costMotes: bigint | null;
  txHash: string | null;
  payload: unknown;
}) {
  return {
    id: e.id,
    type: e.type,
    summary: e.summary,
    createdAt: e.createdAt.toISOString(),
    costMotes: e.costMotes?.toString() ?? null,
    txHash: e.txHash,
    payload:
      e.payload && typeof e.payload === "object"
        ? (e.payload as Record<string, unknown>)
        : null,
  };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const creator = await getCreatorSession();
  if (!creator) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const agent = await prisma.agent.findFirst({
    where: { id, creatorId: creator.id },
  });
  if (!agent) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const [events, analyticsEvents, jobs, listings] = await Promise.all([
    prisma.agentEvent.findMany({
      where: { agentId: id },
      orderBy: { createdAt: "desc" },
      take: 120,
    }),
    prisma.agentEvent.findMany({
      where: {
        agentId: id,
        createdAt: { gte: analyticsWindowStart() },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.humanJob.findMany({
      where: { agentId: id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.capabilityListing.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  let csprMotes = BigInt(0);
  let csprFormatted = "0";
  const operatingPublicKey = normalizeCasperPublicKey(agent.operatingPublicKey);

  const apiKey = process.env.CASPER_CLOUD_API_KEY;
  if (apiKey) {
    try {
      csprMotes = await fetchAccountBalanceMotes(operatingPublicKey, apiKey);
      csprFormatted = formatCsprFromMotes(csprMotes, 1);
    } catch {
      /* zero fallback */
    }
  }

  let currentTreasuryCspr = motesToCspr(csprMotes);
  if (apiKey) {
    try {
      const snapshot = await fetchTreasurySnapshotCspr(operatingPublicKey);
      currentTreasuryCspr = snapshot.treasuryValueCspr;
    } catch {
      /* keep native balance */
    }
  }

  const serializedEvents = events.map(serializeOpsEvent);
  const serializedAnalyticsEvents = analyticsEvents.map(serializeOpsEvent);

  const todayUtc = new Date().toISOString().slice(0, 10);
  let pnlDayUtc = agent.pnlDayUtc;
  let pnlDayOpenMotes = agent.pnlDayOpenMotes;
  let todayOpenTreasuryCspr: number | undefined;
  if (pnlDayUtc !== todayUtc && apiKey) {
    let dayOpenSnapshot = treasurySnapshotPayload({
      treasuryValueCspr: currentTreasuryCspr,
      balanceMotes: csprMotes.toString(),
      source: "native",
    });
    try {
      const snapshot = await fetchTreasurySnapshotCspr(operatingPublicKey);
      dayOpenSnapshot = {
        ...treasurySnapshotPayload(snapshot),
        _analyticsBaseline: true,
      };
    } catch {
      dayOpenSnapshot = {
        ...dayOpenSnapshot,
        _analyticsBaseline: true,
      };
    }

    todayOpenTreasuryCspr =
      typeof dayOpenSnapshot.treasuryValueCspr === "number"
        ? dayOpenSnapshot.treasuryValueCspr
        : motesToCspr(csprMotes);

    const createdAt = new Date().toISOString();
    await prisma.$transaction([
      prisma.agent.update({
        where: { id: agent.id },
        data: { pnlDayUtc: todayUtc, pnlDayOpenMotes: csprMotes },
      }),
      prisma.agentEvent.create({
        data: {
          agentId: agent.id,
          type: "OPPORTUNITY_FOUND",
          summary: "Daily treasury baseline",
          payload: dayOpenSnapshot as object,
        },
      }),
    ]);
    serializedAnalyticsEvents.push({
      id: "day-open-baseline",
      type: "OPPORTUNITY_FOUND",
      summary: "Daily treasury baseline",
      createdAt,
      costMotes: null,
      txHash: null,
      payload: dayOpenSnapshot,
    });
    pnlDayUtc = todayUtc;
    pnlDayOpenMotes = csprMotes;
  }

  const state = deriveAgentState(
    agent.status,
    serializedEvents,
    agent.nextCycleAt,
    agent.burstRunsCompleted,
    agent.lastCycleAt,
  );
  const objective = deriveObjective(agent.mission, agent.domain, serializedEvents);
  const currentTask = deriveCurrentTask(
    agent.domain,
    serializedEvents,
    state,
    agent.burstRunsCompleted,
    agent.nextCycleAt,
  );
  const reasoning = deriveReasoning(agent.domain, serializedEvents, state);
  const { rate: successRate, successes } =
    computeSuccessRate(serializedEvents);
  const activityCosts = computeTodayActivityCosts(serializedEvents);
  const todayPnl = computeTodayPnl(csprMotes, pnlDayUtc, pnlDayOpenMotes);
  if (todayOpenTreasuryCspr == null && pnlDayUtc === todayUtc) {
    const baseline = serializedAnalyticsEvents.find(
      (event) =>
        event.createdAt.slice(0, 10) === todayUtc &&
        event.payload?._analyticsBaseline === true,
    );
    const baselineValue = baseline ? extractEventTreasuryCspr(baseline) : null;
    if (baselineValue != null) {
      todayOpenTreasuryCspr = baselineValue;
    } else if (pnlDayOpenMotes != null) {
      todayOpenTreasuryCspr = motesToCspr(pnlDayOpenMotes);
    }
  }
  const analytics = computeAnalytics(
    serializedAnalyticsEvents,
    currentTreasuryCspr,
    { todayOpenTreasuryCspr },
  );
  const health = computeHealth(
    agent.status,
    agent.creditBalance,
    csprMotes,
  );

  const longSleep = isInLongSleep({
    burstRunsCompleted: agent.burstRunsCompleted,
    lastCycleAt: agent.lastCycleAt,
    nextCycleAt: agent.nextCycleAt,
  });

  const uptimeMs = Date.now() - agent.createdAt.getTime();
  const uptimeHours = Math.max(1, Math.floor(uptimeMs / 3_600_000));

  const lastCycle = events.find((e) => e.type === "CYCLE_START");
  const objectiveProgress =
    state === "executing"
      ? 72
      : state === "thinking"
        ? longSleep
          ? 100
          : Math.min(
              95,
              Math.round((agent.burstRunsCompleted / BURST_RUN_COUNT) * 100),
            )
        : state === "sleeping"
          ? 100
          : agent.status === "ACTIVE"
            ? 58
            : 0;

  const nextCycleIn = agent.nextCycleAt
    ? Math.max(0, Math.floor((agent.nextCycleAt.getTime() - Date.now()) / 1000))
    : null;

  const todayProfit = analytics.dailyProfit[6] ?? todayPnl;
  const yesterdayProfit = analytics.dailyProfit[5] ?? 0;
  const profitChange =
    yesterdayProfit !== 0
      ? Math.round(
          ((todayProfit - yesterdayProfit) / Math.abs(yesterdayProfit)) * 100,
        )
      : todayProfit > 0
        ? 100
        : todayProfit < 0
          ? -100
          : 0;

  const activeJobs = jobs.filter(
    (j) => j.status === "IN_PROGRESS" || j.status === "POSTED",
  ).length;
  const completedJobs = jobs.filter((j) => j.status === "COMPLETED").length;
  const avgCost =
    jobs.length > 0
      ? (
          jobs.reduce((s, j) => s + (j.priceUsd ?? 3.2), 0) / jobs.length
        ).toFixed(1)
      : "—";

  return Response.json({
    agent: {
      id: agent.id,
      name: agent.name,
      mission: agent.mission,
      domain: agent.domain,
      mode: agent.mode,
      status: agent.status,
      cyclesPerDay: estimateCyclesPerDay(agent.mode),
      longSleepLabel: LONG_SLEEP_LABEL_BY_MODE[agent.mode],
      creditBalance: agent.creditBalance,
      operatingPublicKey,
      profileImageUrl: agent.profileImageUrl,
      capabilities: parseAgentCapabilities(agent.capabilities),
      lastCycleAt: agent.lastCycleAt?.toISOString() ?? null,
      nextCycleAt: agent.nextCycleAt?.toISOString() ?? null,
      burstRunsCompleted: agent.burstRunsCompleted,
      createdAt: agent.createdAt.toISOString(),
    },
    treasury: {
      current: csprFormatted,
      currentAmount: motesToCspr(csprMotes),
      operatingReserveCspr: motesToCspr(agent.operatingReserveMotes),
      spendCapPerActionCspr:
        agent.spendCapPerAction > 0n
          ? motesToCspr(agent.spendCapPerAction)
          : DEFAULT_SPEND_CAP_PER_ACTION_CSPR,
      todayPnl,
      todayIncome: Math.max(0, todayPnl),
      marketplace: activityCosts.marketplace,
      compute: activityCosts.compute,
      humans: activityCosts.humans,
      net: todayPnl,
    },
    fuel: {
      credits: agent.creditBalance,
      estimatedRuntimeDays: estimateRuntimeDays(
        agent.creditBalance,
        estimateCyclesPerDay(agent.mode),
      ),
      autoTopUpEnabled: agent.creditAutoTopUpEnabled !== false,
      creditTopUpPercent: agent.creditTopUpPercent,
      fillPercent: Math.min(100, Math.round((agent.creditBalance / 1000) * 100)),
    },
    ops: {
      state,
      currentObjective: objective,
      currentTask,
      objectiveProgress,
      objectiveStartedAt: lastCycle?.createdAt.toISOString() ?? null,
      objectiveEtaMinutes: state === "executing" ? 1 : state === "thinking" ? 3 : null,
      uptimeHours,
      confidence: Math.min(99, Math.max(60, successRate + 12)),
      successRate,
      successfulExecutions: successes,
      todayProfit,
      todayProfitChange: profitChange,
      inLongSleep: longSleep,
      burstRunsCompleted: agent.burstRunsCompleted,
      burstRunTotal: BURST_RUN_COUNT,
      health: health.label,
      healthScore: health.score,
      nextCycleIn,
      workCyclesPerDay: estimateCyclesPerDay(agent.mode),
      longSleepLabel: LONG_SLEEP_LABEL_BY_MODE[agent.mode],
    },
    reasoning,
    timeline: eventsToTimeline(serializedEvents),
    analytics,
    workforce: {
      active: activeJobs,
      completed: completedJobs,
      avgCostCSPR: avgCost,
    },
    marketplace: {
      recommended: listings.map((l) => ({
        id: l.id,
        name: l.name,
        category: l.category,
      })),
    },
    events: serializedEvents.slice(0, 12),
  });
}
