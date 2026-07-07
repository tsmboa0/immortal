import cron from "node-cron";
import { prisma, AgentStatus } from "@immortal/db";
import {
  runAgentCycle,
  runAgentTreasuryMaintenance,
  processSweepQueue,
  logAgentError,
} from "@immortal/agent-runtime";

async function pollAgents() {
  const now = new Date();
  const agents = await prisma.agent.findMany({
    where: {
      status: AgentStatus.ACTIVE,
      OR: [{ nextCycleAt: null }, { nextCycleAt: { lte: now } }],
    },
    take: 10,
  });

  if (agents.length === 0) {
    const all = await prisma.agent.findMany({
      select: { id: true, name: true, status: true, nextCycleAt: true },
    });
    if (all.length === 0) {
      console.log("[worker] No agents deployed — idle");
      return;
    }
    console.log(
      `[worker] No eligible agents this tick (${all.length} deployed):`,
    );
    for (const a of all) {
      const next =
        a.nextCycleAt && a.nextCycleAt > now
          ? `next cycle ${a.nextCycleAt.toISOString()}`
          : "cycle due";
      console.log(`  · ${a.name} (${a.status}) — ${next}`);
    }
    return;
  }

  console.log(`[worker] Running ${agents.length} agent cycle(s)...`);

  for (const agent of agents) {
    try {
      console.log(`[worker] Cycle start: ${agent.name} (${agent.id})`);
      await runAgentCycle(agent.id);
      await runAgentTreasuryMaintenance(agent.id);
      console.log(`[worker] Cycle done: ${agent.name}`);
    } catch (e) {
      logAgentError(agent.name, agent.id, "runAgentCycle threw", e);
      await prisma.agentEvent.create({
        data: {
          agentId: agent.id,
          type: "ERROR",
          summary: e instanceof Error ? e.message : "Cycle error",
          payload: {
            stack: e instanceof Error ? e.stack : undefined,
            phase: "runAgentCycle",
          } as object,
        },
      });
    }
  }
}

console.log("Immortal worker started — polling every minute");
cron.schedule("* * * * *", async () => {
  const sweeps = await processSweepQueue();
  if (sweeps > 0) {
    console.log(`[worker] Processed ${sweeps} queued sweep(s)`);
  }
  await pollAgents();
});

/** End-of-day UTC credit top-ups and scheduled sweeps for all active agents. */
cron.schedule("5 0 * * *", async () => {
  const agents = await prisma.agent.findMany({
    where: { status: AgentStatus.ACTIVE },
    select: { id: true, name: true },
  });
  for (const agent of agents) {
    try {
      await runAgentTreasuryMaintenance(agent.id);
    } catch (e) {
      console.error(`[worker] Treasury maintenance failed for ${agent.name}:`, e);
    }
  }
});
processSweepQueue().then((n) => {
  if (n > 0) console.log(`[worker] Processed ${n} queued sweep(s) on startup`);
});
pollAgents();
