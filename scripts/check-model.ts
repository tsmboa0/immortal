import { prisma } from "@immortal/db";
import { resolveCreatorModel } from "../packages/agent-runtime/src/model-resolver";

async function main() {
  const agent = await prisma.agent.findFirst({
    where: { id: "cd5654e229b3f255" },
  });
  if (!agent) throw new Error("no agent");
  const m = await resolveCreatorModel(agent.creatorId);
  console.log({
    groqEnv: Boolean(process.env.GROQ_API_KEY),
    openaiEnv: Boolean(process.env.OPENAI_API_KEY),
    provider: m?.provider,
    model: m?.model,
  });
  await prisma.$disconnect();
}

main();
