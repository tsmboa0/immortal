import { prisma } from "@immortal/db";
import { runOperatorChat } from "../packages/agent-runtime/src/agent-cycle";

async function main() {
  const agent = await prisma.agent.findFirst({
    where: { id: "cd5654e229b3f255" },
  });
  if (!agent) throw new Error("agent not found");

  const questions = [
    "what defi opportunities are available to me right now?",
    "what action do you think i should take?",
    "what defi opportunities are available and which action would you advise?",
  ];

  for (const message of questions) {
    const start = Date.now();
    const reply = await runOperatorChat({ agent, message, history: [] });
    console.log(`\n=== ${message} (${Date.now() - start}ms) ===\n`);
    console.log(reply);
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
