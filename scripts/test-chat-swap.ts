/**
 * End-to-end operator chat swap test (no HTTP). Usage:
 *   npx tsx scripts/test-chat-swap.ts [agentId] [amountCspr]
 */
import { prisma } from "@immortal/db";
import { runOperatorChat } from "../packages/agent-runtime/src/agent-cycle";

async function main() {
  const agentId = process.argv[2] ?? "cd5654e229b3f255";
  const amount = process.argv[3] ?? "1";

  const agent = await prisma.agent.findFirst({ where: { id: agentId } });
  if (!agent) {
    console.error("Agent not found:", agentId);
    process.exit(1);
  }

  const message = `Swap exactly ${amount} CSPR for sCSPR now. Use get_quote, build_swap, then sign_and_submit. Report the tx hash.`;
  console.log("Agent:", agent.name, agentId);
  console.log("Message:", message);
  console.log("---");

  try {
    const reply = await runOperatorChat({
      agent,
      message,
      history: [],
    });
    console.log("\n✓ Chat reply:\n", reply);
  } catch (error) {
    console.error("\n✗ Chat failed:");
    console.error(error instanceof Error ? error.message : error);
    if (error instanceof Error && error.stack) {
      console.error(error.stack.split("\n").slice(0, 8).join("\n"));
    }
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
