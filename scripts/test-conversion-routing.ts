import { prisma } from "@immortal/db";
import {
  parseConversionComparisonIntent,
  parsePortfolioIntent,
} from "../packages/agent-runtime/src/operator-direct";
import { runOperatorChat } from "../packages/agent-runtime/src/agent-cycle";

async function main() {
  const msg1 = "what tokens do i hold and what amounts ?";
  const msg2 =
    "if i want to convert CSPR for one of the CEP-18 token, what amount of the other token will i get ?";

  console.log("portfolio intent 1:", parsePortfolioIntent(msg1));
  console.log("portfolio intent 2:", parsePortfolioIntent(msg2));
  console.log("conversion intent 2:", parseConversionComparisonIntent(msg2));

  const agent = await prisma.agent.findFirst({
    where: { id: "cd5654e229b3f255" },
  });
  if (!agent) throw new Error("no agent");

  for (const message of [msg1, msg2]) {
    const start = Date.now();
    const reply = await runOperatorChat({ agent, message, history: [] });
    console.log(`\n=== ${message.slice(0, 60)}... (${Date.now() - start}ms) ===\n`);
    console.log(reply);
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
