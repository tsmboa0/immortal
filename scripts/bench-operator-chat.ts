/**
 * Benchmark operator chat tools and latency.
 * Usage: npx tsx scripts/bench-operator-chat.ts [agentId]
 */
import { prisma } from "@immortal/db";
import { fetchAgentPortfolio } from "../packages/agent-tools/src/portfolio";
import { runOpportunityScan } from "../packages/agent-tools/src/opportunity-scan";
import {
  buildOperatorChatTools,
  getWalletBalance,
} from "../packages/agent-tools/src";
import type { AgentToolContext } from "../packages/agent-tools/src/types";
import { runOperatorChat } from "../packages/agent-runtime/src/agent-cycle";

async function time<T>(label: string, fn: () => Promise<T>): Promise<T> {
  const start = Date.now();
  try {
    const result = await fn();
    console.log(`  ✓ ${label}: ${Date.now() - start}ms`);
    return result;
  } catch (error) {
    console.log(`  ✗ ${label}: ${Date.now() - start}ms — ${error instanceof Error ? error.message : error}`);
    throw error;
  }
}

async function main() {
  const agentId = process.argv[2] ?? "cd5654e229b3f255";
  const agent = await prisma.agent.findFirst({ where: { id: agentId } });
  if (!agent) {
    console.error("Agent not found:", agentId);
    process.exit(1);
  }

  const ctx: AgentToolContext = {
    agentId: agent.id,
    domain: agent.domain,
    mission: agent.mission,
    operatingPublicKey: agent.operatingPublicKey,
    skillsPath: agent.skillsPath,
    capabilities: (agent.capabilities as Record<string, boolean>) ?? {},
    spendCapPerActionMotes: agent.spendCapPerAction,
    operatingReserveMotes: agent.operatingReserveMotes,
    mode: agent.mode,
    session: {},
  };

  console.log("Agent:", agent.name, agent.domain);
  console.log("\n--- Tool inventory ---");
  const tools = buildOperatorChatTools(ctx);
  const schemaBytes = JSON.stringify(
    tools.map((t) => ({ name: t.name, description: t.description })),
  ).length;
  console.log(`  Tools: ${tools.length}, schema metadata ~${schemaBytes} bytes`);
  console.log(`  Names: ${tools.map((t) => t.name).join(", ")}`);

  console.log("\n--- Individual tool latency ---");
  await time("get_wallet_balance", () => getWalletBalance(agent.operatingPublicKey));
  await time("fetchAgentPortfolio", () => fetchAgentPortfolio(agent.operatingPublicKey));
  await time("scan_opportunities", () => runOpportunityScan(ctx));

  console.log("\n--- Direct chat paths (no LLM) ---");
  await time("direct portfolio", () =>
    runOperatorChat({
      agent,
      message: "What CEP-18 tokens do I have and what are their balances?",
      history: [],
    }).then((reply) => console.log("  Preview:", reply.slice(0, 150))),
  );

  await time("direct opportunities", () =>
    runOperatorChat({
      agent,
      message: "What DeFi opportunities are available and what action should I take?",
      history: [],
    }).then((reply) => console.log("  Preview:", reply.slice(0, 150))),
  );

  await time("direct token balance", () =>
    runOperatorChat({
      agent,
      message: "What is my sCSPR balance?",
      history: [],
    }).then((reply) => console.log("  Preview:", reply.slice(0, 100))),
  );

  console.log("\n--- Skipping full ReAct chat (OpenAI TPM may be exhausted) ---");

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
