import { prisma } from "@immortal/db";
import { executeAgentSweep, type SweepOptions, type SweepResult } from "./sweep";

export interface QueueSweepOptions {
  reason?: "manual" | "scheduled";
  amountCspr?: number;
}

export async function queueAgentSweep(
  agentId: string,
  options: QueueSweepOptions = {},
) {
  const reason = options.reason ?? "manual";
  const payload: Record<string, unknown> = {};
  if (options.amountCspr != null && options.amountCspr > 0) {
    payload.amountCspr = options.amountCspr;
  }

  const existing = await prisma.sweepJob.findFirst({
    where: { agentId, status: "PENDING" },
  });
  if (existing) return existing;

  return prisma.sweepJob.create({
    data: {
      agentId,
      reason,
      status: "PENDING",
      payload: payload as object,
    },
  });
}

function sweepOptionsFromJob(
  reason: string,
  payload: unknown,
): SweepOptions {
  const p =
    payload && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : {};

  const amountCspr = Number(p.amountCspr);
  if (reason === "manual" && Number.isFinite(amountCspr) && amountCspr > 0) {
    const withdrawMotes = BigInt(Math.floor(amountCspr * 1e9));
    return { reason: "manual", withdrawMotes };
  }

  return {
    reason: reason === "scheduled" ? "scheduled" : "manual",
  };
}

export async function processSweepQueue(limit = 5): Promise<number> {
  const jobs = await prisma.sweepJob.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: limit,
  });

  for (const job of jobs) {
    await prisma.sweepJob.update({
      where: { id: job.id },
      data: { status: "PROCESSING" },
    });

    try {
      const options = sweepOptionsFromJob(job.reason, job.payload);
      const result: SweepResult = await executeAgentSweep(job.agentId, options);

      await prisma.sweepJob.update({
        where: { id: job.id },
        data: {
          status: result.ok ? "COMPLETED" : "FAILED",
          result: result as object,
          error: result.ok ? null : result.message,
          processedAt: new Date(),
        },
      });
    } catch (error) {
      await prisma.sweepJob.update({
        where: { id: job.id },
        data: {
          status: "FAILED",
          error: error instanceof Error ? error.message : String(error),
          processedAt: new Date(),
        },
      });
    }
  }

  return jobs.length;
}
