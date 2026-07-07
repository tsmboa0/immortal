import { prisma } from "@immortal/db";
import { decryptAgentSecretKey } from "./agent-crypto";
import { normalizeCasperPublicKey, parseCsprCloudBalanceMotes } from "./casper-keys";
import { transferMotes } from "./casper-transfer";

const CSPR_CLOUD = "https://api.testnet.cspr.cloud";

/** Estimated gas per native transfer (payment amount + buffer). */
const TRANSFER_FEE_MOTES = BigInt(3_000_000_000);
const MIN_LEG_MOTES = BigInt(1_000_000_000);
const DEFAULT_COMPUTE_TREASURY =
  "0203f032edb25d64c976b1ca93f38bf29344cb54a82e94cb3da05dd692be9aaf577d";

export interface SweepTransferLeg {
  label: string;
  targetPublicKey: string;
  amountMotes: string;
  txHash?: string;
}

export interface SweepResult {
  ok: boolean;
  skipped: boolean;
  message: string;
  reserveMotes: string;
  balanceBeforeMotes: string;
  computePercent: number;
  transfers: SweepTransferLeg[];
}

export interface SweepOptions {
  reason?: "manual" | "scheduled";
  /** Partial manual withdrawal to creator only (motes). */
  withdrawMotes?: bigint;
}

function getComputePercent(): number {
  const raw = Number(process.env.COMPUTE_TREASURY_PERCENT ?? "7.5");
  if (!Number.isFinite(raw)) return 7.5;
  return Math.min(10, Math.max(5, raw));
}

function getComputeTreasuryPublicKey(): string {
  return normalizeCasperPublicKey(
    process.env.COMPUTE_TREASURY_PUBLIC_KEY ?? DEFAULT_COMPUTE_TREASURY,
  );
}

async function fetchBalanceMotes(publicKey: string): Promise<bigint> {
  const apiKey = process.env.CASPER_CLOUD_API_KEY;
  if (!apiKey) return BigInt(0);

  const normalized = normalizeCasperPublicKey(publicKey);
  const res = await fetch(`${CSPR_CLOUD}/accounts/${normalized}/balance`, {
    headers: { authorization: apiKey },
  });
  if (!res.ok) return BigInt(0);
  const json = await res.json();
  return parseCsprCloudBalanceMotes(json);
}

function splitEarnings(
  earningsMotes: bigint,
  computePercent: number,
): { computeMotes: bigint; creatorMotes: bigint } {
  const pct = BigInt(Math.round(computePercent * 100));
  const computeMotes = (earningsMotes * pct) / BigInt(10_000);
  const creatorMotes = earningsMotes - computeMotes;
  return { computeMotes, creatorMotes };
}

function nextTransferId(agentId: string, leg: number): number {
  const base = Date.now() % 2_000_000_000;
  let hash = 0;
  for (let i = 0; i < agentId.length; i++) {
    hash = (hash * 31 + agentId.charCodeAt(i)) >>> 0;
  }
  return (base + hash + leg) % 2_000_000_000;
}

async function recordSweepEvent(params: {
  agentId: string;
  reason: string;
  summary: string;
  payload: object;
  txHash?: string;
  costMotes?: bigint;
}) {
  await prisma.agentEvent.create({
    data: {
      agentId: params.agentId,
      type: "SWEEP",
      summary: params.summary,
      payload: params.payload as object,
      txHash: params.txHash,
      costMotes: params.costMotes,
    },
  });
}

export async function executeAgentSweep(
  agentId: string,
  options?: SweepOptions,
): Promise<SweepResult> {
  const agent = await prisma.agent.findUnique({
    where: { id: agentId },
    include: { creator: true },
  });

  if (!agent) {
    return {
      ok: false,
      skipped: true,
      message: "Agent not found",
      reserveMotes: "0",
      balanceBeforeMotes: "0",
      computePercent: getComputePercent(),
      transfers: [],
    };
  }

  const reserve = agent.operatingReserveMotes;
  const balance = await fetchBalanceMotes(agent.operatingPublicKey);
  const computePercent = getComputePercent();
  const computeTreasury = getComputeTreasuryPublicKey();
  const creatorPublicKey = normalizeCasperPublicKey(agent.creator.publicKey);
  const reason = options?.reason ?? "manual";

  if (reason === "manual" && !options?.withdrawMotes) {
    return {
      ok: false,
      skipped: true,
      message: "Manual withdrawal requires an amount — use the dashboard withdraw form",
      reserveMotes: agent.operatingReserveMotes.toString(),
      balanceBeforeMotes: "0",
      computePercent: getComputePercent(),
      transfers: [],
    };
  }

  const baseResult = {
    reserveMotes: reserve.toString(),
    balanceBeforeMotes: balance.toString(),
    computePercent,
    transfers: [] as SweepTransferLeg[],
  };

  const secretKeyPem = decryptAgentSecretKey(agent.encryptedSecretKey);
  const transfers: SweepTransferLeg[] = [];

  // —— Partial manual withdrawal (creator only) ——
  if (options?.withdrawMotes != null && options.withdrawMotes > BigInt(0)) {
    const requested = options.withdrawMotes;
    const maxWithdraw = balance - reserve - TRANSFER_FEE_MOTES;

    if (maxWithdraw < MIN_LEG_MOTES) {
      return {
        ...baseResult,
        ok: true,
        skipped: true,
        message:
          "Insufficient balance above operating reserve to withdraw after gas",
      };
    }

    const amountMotes =
      requested > maxWithdraw ? maxWithdraw : requested;

    if (amountMotes < MIN_LEG_MOTES) {
      return {
        ...baseResult,
        ok: true,
        skipped: true,
        message: "Withdrawal amount below minimum transfer threshold (1 CSPR)",
      };
    }

    try {
      const { txHash } = await transferMotes({
        secretKeyPem,
        targetPublicKey: creatorPublicKey,
        amountMotes,
        transferId: nextTransferId(agentId, 0),
      });
      transfers.push({
        label: "creator_withdrawal",
        targetPublicKey: creatorPublicKey,
        amountMotes: amountMotes.toString(),
        txHash,
      });

      const creatorCspr = Number(amountMotes) / 1e9;
      await recordSweepEvent({
        agentId,
        reason,
        summary: `Withdrawal — ${creatorCspr.toFixed(4)} CSPR sent to creator`,
        payload: {
          reason,
          mode: "partial_manual",
          requestedMotes: requested.toString(),
          amountMotes: amountMotes.toString(),
          reserveMotes: reserve.toString(),
          balanceBeforeMotes: balance.toString(),
          creatorPublicKey,
          transfers,
        },
        txHash,
        costMotes: amountMotes,
      });

      return {
        ...baseResult,
        ok: true,
        skipped: false,
        message: `Withdrew ${creatorCspr.toFixed(4)} CSPR to your wallet`,
        transfers,
      };
    } catch (error) {
      await prisma.agentEvent.create({
        data: {
          agentId,
          type: "ERROR",
          summary: "Withdrawal transfer failed",
          payload: {
            error: error instanceof Error ? error.message : String(error),
            reason,
          } as object,
        },
      });
      return {
        ...baseResult,
        ok: false,
        skipped: false,
        message:
          error instanceof Error ? error.message : "Withdrawal transfer failed",
        transfers,
      };
    }
  }

  // —— Scheduled full sweep (excess above reserve) ——
  if (balance <= reserve) {
    return {
      ...baseResult,
      ok: true,
      skipped: true,
      message: "Balance at or below operating reserve — nothing to sweep",
    };
  }

  const excess = balance - reserve;
  const gasBudget = TRANSFER_FEE_MOTES * BigInt(2);
  const earnings = excess - gasBudget;

  if (earnings < MIN_LEG_MOTES) {
    return {
      ...baseResult,
      ok: true,
      skipped: true,
      message:
        "Excess above reserve is too small to sweep after estimated transfer fees",
    };
  }

  let { computeMotes, creatorMotes } = splitEarnings(earnings, computePercent);

  if (computeMotes > BigInt(0) && computeMotes < MIN_LEG_MOTES) {
    creatorMotes += computeMotes;
    computeMotes = BigInt(0);
  }
  if (creatorMotes > BigInt(0) && creatorMotes < MIN_LEG_MOTES) {
    computeMotes += creatorMotes;
    creatorMotes = BigInt(0);
  }

  if (computeMotes < MIN_LEG_MOTES && creatorMotes < MIN_LEG_MOTES) {
    return {
      ...baseResult,
      ok: true,
      skipped: true,
      message: "Sweep amounts below minimum transfer threshold",
    };
  }

  let legIndex = 0;

  try {
    if (computeMotes >= MIN_LEG_MOTES) {
      const { txHash } = await transferMotes({
        secretKeyPem,
        targetPublicKey: computeTreasury,
        amountMotes: computeMotes,
        transferId: nextTransferId(agentId, legIndex++),
      });
      transfers.push({
        label: "compute_treasury",
        targetPublicKey: computeTreasury,
        amountMotes: computeMotes.toString(),
        txHash,
      });
    }

    if (creatorMotes >= MIN_LEG_MOTES) {
      const { txHash } = await transferMotes({
        secretKeyPem,
        targetPublicKey: creatorPublicKey,
        amountMotes: creatorMotes,
        transferId: nextTransferId(agentId, legIndex++),
      });
      transfers.push({
        label: "creator_sweep",
        targetPublicKey: creatorPublicKey,
        amountMotes: creatorMotes.toString(),
        txHash,
      });
    }
  } catch (error) {
    const partial = transfers.length > 0;
    await prisma.agentEvent.create({
      data: {
        agentId,
        type: "ERROR",
        summary: partial
          ? "Sweep partially failed after one transfer"
          : "Sweep transfer failed",
        payload: {
          error: error instanceof Error ? error.message : String(error),
          transfers,
          reason,
        } as object,
      },
    });

    return {
      ...baseResult,
      ok: false,
      skipped: false,
      message:
        error instanceof Error ? error.message : "Sweep transfer failed",
      transfers,
    };
  }

  const computeLeg = transfers.find((t) => t.label === "compute_treasury");
  const creatorLeg = transfers.find((t) => t.label === "creator_sweep");
  const computeCspr = computeLeg
    ? Number(BigInt(computeLeg.amountMotes)) / 1e9
    : 0;
  const creatorCspr = creatorLeg
    ? Number(BigInt(creatorLeg.amountMotes)) / 1e9
    : 0;

  await recordSweepEvent({
    agentId,
    reason,
    summary: `Scheduled sweep — ${creatorCspr.toFixed(2)} CSPR to creator, ${computeCspr.toFixed(2)} CSPR to compute treasury`,
    payload: {
      reason,
      mode: "scheduled_full",
      computePercent,
      reserveMotes: reserve.toString(),
      balanceBeforeMotes: balance.toString(),
      creatorPublicKey,
      computeTreasuryPublicKey: computeTreasury,
      transfers,
    },
    txHash: creatorLeg?.txHash ?? computeLeg?.txHash,
    costMotes: computeLeg
      ? BigInt(computeLeg.amountMotes) + BigInt(creatorLeg?.amountMotes ?? "0")
      : BigInt(creatorLeg?.amountMotes ?? "0"),
  });

  await prisma.agent.update({
    where: { id: agentId },
    data: { lastSweepAt: new Date() },
  });

  return {
    ...baseResult,
    ok: true,
    skipped: false,
    message: `Swept ${creatorCspr.toFixed(2)} CSPR to creator and ${computeCspr.toFixed(2)} CSPR to compute treasury`,
    transfers,
  };
}

/** @deprecated Use maybeRunScheduledSweep — cycle sweeps are disabled by default. */
export async function sweepEarnings(agentId: string): Promise<SweepResult> {
  return executeAgentSweep(agentId, { reason: "scheduled" });
}

export async function maybeRunScheduledSweep(
  agentId: string,
): Promise<SweepResult | null> {
  const agent = await prisma.agent.findUnique({ where: { id: agentId } });
  if (!agent?.sweepFrequencyDays || agent.sweepFrequencyDays < 1) {
    return null;
  }

  const intervalMs = agent.sweepFrequencyDays * 86_400_000;
  const last = agent.lastSweepAt?.getTime() ?? 0;
  if (Date.now() - last < intervalMs) {
    return null;
  }

  return executeAgentSweep(agentId, { reason: "scheduled" });
}
