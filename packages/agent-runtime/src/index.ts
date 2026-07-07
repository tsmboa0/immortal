import {
  prisma,
  AgentStatus,
  MIN_CREDITS,
  AUTO_TOPUP_THRESHOLD,
  CREDITS_PER_CSPR,
  type Agent,
} from "@immortal/db";
import { normalizeCasperPublicKey, parseCsprCloudBalanceMotes } from "./casper-keys";
import {
  executeAgentSweep,
  maybeRunScheduledSweep,
} from "./sweep";
import { runLangGraphCycle } from "./agent-cycle";
import { resolveCreatorModel } from "./model-resolver";
import { scheduleAfterCycle, LONG_SLEEP_LABEL_BY_MODE } from "./cycle-schedule";
import {
  logAgentError,
  logAgentPhase,
} from "./cycle-logger";
import {
  fetchTreasurySnapshotCspr,
  treasurySnapshotPayload,
} from "@immortal/agent-tools";

export { executeAgentSweep, maybeRunScheduledSweep };
export { executeAgentTokenWithdraw } from "./token-withdraw";
export type { TokenWithdrawOptions } from "./token-withdraw";
export type { SweepResult } from "./sweep";
export { generateAgentKeyPair } from "./keygen";
export { queueAgentSweep, processSweepQueue } from "./sweep-queue";
export { createChatModel, invokeWithModelFallback, isLlmRateLimitError, isLlmContextTooLargeError, isRetryableModelError, isQuotaExhaustedError } from "./llm";
export {
  sanitizeGroqToolCallName,
  isGroqHarmonyModel,
  isGroqToolUseFailedError,
} from "./groq-harmony";
export { resolveCreatorModel } from "./model-resolver";
export { runOperatorChat, type OperatorChatChannel } from "./agent-cycle";
export {
  buildAgentRegistryRegisterDeploy,
  fetchPackageHashFromInstallTx,
  getRegistryExplorerUrl,
  getRegistryPackageHash,
  parseRegisterAgentId,
  waitForTransactionSuccess,
} from "./agent-registry";
export {
  BURST_RUN_COUNT,
  BURST_PAUSE_MS,
  LONG_SLEEP_LABEL_BY_MODE,
  LONG_SLEEP_MS_BY_MODE,
  estimateCyclesPerDay,
  isInLongSleep,
  longSleepMsForMode,
  scheduleAfterCycle,
} from "./cycle-schedule";

const CYCLE_CREDIT_BASE = 50;
const CYCLE_CREDIT_PER_TOOL = 5;
const CSPR_CLOUD = "https://api.testnet.cspr.cloud";
const ONE_CSPR_MOTES = BigInt(1_000_000_000);

async function getOnChainBalanceMotes(publicKey: string): Promise<bigint> {
  const apiKey = process.env.CASPER_CLOUD_API_KEY;
  if (!apiKey) return BigInt(0);
  try {
    const normalized = normalizeCasperPublicKey(publicKey);
    const res = await fetch(`${CSPR_CLOUD}/accounts/${normalized}/balance`, {
      headers: { authorization: apiKey },
    });
    if (!res.ok) return BigInt(0);
    const json = await res.json();
    return parseCsprCloudBalanceMotes(json);
  } catch {
    return BigInt(0);
  }
}

function utcDay(): string {
  return new Date().toISOString().slice(0, 10);
}

async function applyCreditTopUp(
  agent: Agent,
  trigger: "low_credits" | "daily",
): Promise<void> {
  if (!agent.creditAutoTopUpEnabled || agent.creditTopUpPercent <= 0) {
    return;
  }

  if (trigger === "low_credits" && agent.creditBalance >= AUTO_TOPUP_THRESHOLD) {
    return;
  }

  const today = utcDay();
  if (trigger === "daily" && agent.lastCreditTopUpDay === today) {
    return;
  }

  const motes = await getOnChainBalanceMotes(agent.operatingPublicKey);
  const reserve = agent.operatingReserveMotes;
  const available = motes > reserve ? motes - reserve : BigInt(0);
  if (available <= BigInt(0)) return;

  const pct = BigInt(
    Math.min(100, Math.max(0, Math.round(agent.creditTopUpPercent))),
  );
  const spendMotes = (available * pct) / BigInt(100);
  if (spendMotes < ONE_CSPR_MOTES) return;

  const creditsToAdd =
    Number(spendMotes / ONE_CSPR_MOTES) * CREDITS_PER_CSPR;
  if (creditsToAdd <= 0) return;

  const newBalance = agent.creditBalance + creditsToAdd;
  await prisma.$transaction([
    prisma.agent.update({
      where: { id: agent.id },
      data: {
        creditBalance: newBalance,
        ...(trigger === "daily" ? { lastCreditTopUpDay: today } : {}),
      },
    }),
    prisma.creditLedger.create({
      data: {
        agentId: agent.id,
        delta: creditsToAdd,
        balance: newBalance,
        reason:
          trigger === "daily"
            ? "auto_topup_daily"
            : "auto_topup_low_credits",
      },
    }),
    prisma.agentEvent.create({
      data: {
        agentId: agent.id,
        type: "CREDIT_TOPUP",
        summary: `Auto top-up (${trigger.replace("_", " ")}): +${creditsToAdd} credits (${agent.creditTopUpPercent}% of excess treasury)`,
        payload: {
          trigger,
          creditTopUpPercent: agent.creditTopUpPercent,
          creditsToAdd,
          spendMotes: spendMotes.toString(),
          availableMotes: available.toString(),
        } as object,
      },
    }),
  ]);
}

export async function runAgentTreasuryMaintenance(
  agentId: string,
): Promise<void> {
  const agent = await prisma.agent.findUnique({ where: { id: agentId } });
  if (!agent || agent.status !== AgentStatus.ACTIVE) return;

  await applyCreditTopUp(agent, "daily");
  const refreshed = await prisma.agent.findUnique({ where: { id: agentId } });
  if (refreshed) {
    await applyCreditTopUp(refreshed, "low_credits");
  }

  await maybeRunScheduledSweep(agentId);
}

async function deductCredits(agent: Agent, amount: number, reason: string) {
  const newBalance = agent.creditBalance - amount;
  await prisma.$transaction([
    prisma.agent.update({
      where: { id: agent.id },
      data: { creditBalance: newBalance },
    }),
    prisma.creditLedger.create({
      data: {
        agentId: agent.id,
        delta: -amount,
        balance: newBalance,
        reason,
      },
    }),
    prisma.agentEvent.create({
      data: {
        agentId: agent.id,
        type: "CREDIT_DEDUCTED",
        summary: `Deducted ${amount} credits: ${reason}`,
        payload: { amount, balance: newBalance },
      },
    }),
  ]);
  return newBalance;
}

async function notifyTelegram(agent: Agent, message: string) {
  const creator = await prisma.creator.findUnique({
    where: { id: agent.creatorId },
  });
  if (!creator?.telegramChatId || !process.env.TELEGRAM_BOT_TOKEN) return;

  await fetch(
    `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: creator.telegramChatId, text: message }),
    },
  );
}

export async function runAgentCycle(agentId: string): Promise<void> {
  const agent = await prisma.agent.findUnique({
    where: { id: agentId },
    include: { creator: true },
  });
  if (!agent || agent.status !== AgentStatus.ACTIVE) return;

  const model = await resolveCreatorModel(agent.creatorId);
  if (!model) {
    await prisma.agent.update({
      where: { id: agentId },
      data: { status: AgentStatus.PAUSED },
    });
    await prisma.agentEvent.create({
      data: {
        agentId,
        type: "ERROR",
        summary: "Paused — AI model not configured (Settings → Models or worker GROQ_API_KEY / OPENAI_API_KEY)",
      },
    });
    return;
  }

  logAgentPhase(agent.name, agentId, "model:resolved", {
    provider: model.provider,
    model: model.model,
  });

  await applyCreditTopUp(agent, "low_credits");

  const refreshed = await prisma.agent.findUnique({ where: { id: agentId } });
  if (!refreshed) return;

  if (refreshed.creditBalance < MIN_CREDITS) {
    await prisma.agent.update({
      where: { id: agentId },
      data: { status: AgentStatus.INSUFFICIENT_CREDITS },
    });
    await notifyTelegram(refreshed, `${refreshed.name}: paused — insufficient credits`);
    return;
  }

  const motes = await getOnChainBalanceMotes(refreshed.operatingPublicKey);
  if (motes < refreshed.operatingReserveMotes) {
    await prisma.agent.update({
      where: { id: agentId },
      data: { status: AgentStatus.INSUFFICIENT_FUNDS },
    });
    await notifyTelegram(refreshed, `${refreshed.name}: paused — fund agent wallet`);
    return;
  }

  const today = utcDay();
  if (refreshed.pnlDayUtc !== today) {
    await prisma.agent.update({
      where: { id: agentId },
      data: { pnlDayUtc: today, pnlDayOpenMotes: motes },
    });
  }

  await prisma.agentEvent.create({
    data: {
      agentId,
      type: "CYCLE_START",
      summary: `Cycle started (${refreshed.domain}, ${refreshed.mode}, ${LONG_SLEEP_LABEL_BY_MODE[refreshed.mode]} rest between bursts)`,
    },
  });

  let actionSummary = "Cycle failed";
  let creditCost = CYCLE_CREDIT_BASE;
  let cycleMeta: Record<string, unknown> = {};

  try {
    logAgentPhase(refreshed.name, agentId, "langgraph:start", {
      domain: refreshed.domain,
      mode: refreshed.mode,
    });
    const result = await runLangGraphCycle(refreshed);
    actionSummary = result.summary;
    creditCost = CYCLE_CREDIT_BASE + result.toolCallCount * CYCLE_CREDIT_PER_TOOL;
    cycleMeta = {
      toolCallCount: result.toolCallCount,
      actionTaken: result.actionTaken,
    };
    logAgentPhase(refreshed.name, agentId, "langgraph:done", cycleMeta);
  } catch (error) {
    actionSummary =
      error instanceof Error ? error.message : "Agent cycle error";
    logAgentError(refreshed.name, agentId, "langgraph failed", error);
    await prisma.agentEvent.create({
      data: {
        agentId,
        type: "ERROR",
        summary: actionSummary,
        payload: {
          error: actionSummary,
          stack: error instanceof Error ? error.stack : undefined,
          phase: "runLangGraphCycle",
        } as object,
      },
    });
  }

  await deductCredits(refreshed, creditCost, "agent cycle (AI + tools)");

  const endingMotes = await getOnChainBalanceMotes(refreshed.operatingPublicKey);
  let cycleTreasuryPayload: Record<string, unknown> = {
    endingBalanceMotes: endingMotes.toString(),
  };
  try {
    cycleTreasuryPayload = {
      ...cycleTreasuryPayload,
      ...treasurySnapshotPayload(
        await fetchTreasurySnapshotCspr(refreshed.operatingPublicKey),
      ),
    };
  } catch {
    /* native ending balance only */
  }

  const schedule = scheduleAfterCycle({
    mode: refreshed.mode,
    burstRunsCompleted: refreshed.burstRunsCompleted,
  });

  await prisma.agent.update({
    where: { id: agentId },
    data: {
      lastCycleAt: new Date(),
      nextCycleAt: schedule.nextCycleAt,
      burstRunsCompleted: schedule.burstRunsCompleted,
    },
  });

  await prisma.agentEvent.create({
    data: {
      agentId,
      type: "CYCLE_END",
      summary: actionSummary,
      payload: {
        ...cycleTreasuryPayload,
        ...cycleMeta,
        burstRunsCompleted: schedule.burstRunsCompleted,
        longSleep: schedule.longSleep,
        nextCycleAt: schedule.nextCycleAt.toISOString(),
      } as object,
    },
  });

  logAgentPhase(refreshed.name, agentId, "cycle:end", {
    summary: actionSummary.slice(0, 200),
    nextCycleAt: schedule.nextCycleAt.toISOString(),
  });

  await notifyTelegram(refreshed, `${refreshed.name}: ${actionSummary}`);
}

export {
  logAgentPhase,
  logAgentToolCall,
  logAgentError,
  logAgentLlmPass,
} from "./cycle-logger";

export default runAgentCycle;
