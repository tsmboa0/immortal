import { clampCsprSpend } from "../packages/agent-tools/src/spend-limits";
import {
  buildDefiCyclePlan,
  getRecentDefiActions,
} from "../packages/agent-runtime/src/defi-cycle-policy";
import { prisma } from "@immortal/db";
import { scanOpportunities } from "@immortal/opportunity-engine";

async function main() {
  const r = clampCsprSpend({
    requestedCspr: 1000,
    nativeBalanceCspr: 94,
    spendCapPerActionMotes: 1000n * 1_000_000_000n,
    operatingReserveMotes: 500n * 1_000_000_000n,
    mode: "AGGRESSIVE",
  });
  console.log("clamp 1000 CSPR with 94 balance →", r);

  const agent = await prisma.agent.findFirst({
    where: { id: "cd5654e229b3f255" },
  });
  if (!agent) {
    console.log("agent not found");
    return;
  }

  const recent = await getRecentDefiActions(agent.id, 5);
  console.log("recent actions:", recent);

  const opps = await scanOpportunities({
    agentId: agent.id,
    domain: agent.domain,
    mission: agent.mission,
    operatingPublicKey: agent.operatingPublicKey,
  });

  const plan = await buildDefiCyclePlan(agent, opps);
  console.log("preferred:", plan?.preferredAction);
  console.log("directive:", plan?.directive);
  console.log(
    "top opp:",
    plan?.reorderedOpportunities[0]?.title,
    plan?.reorderedOpportunities[0]?.confidence,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
