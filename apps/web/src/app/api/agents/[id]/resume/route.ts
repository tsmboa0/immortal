import { prisma, AgentStatus } from "@immortal/db";
import { resolveCreatorModel } from "@immortal/agent-runtime";
import { getCreatorSession } from "@/lib/session";

async function assertOwner(agentId: string) {
  const creator = await getCreatorSession();
  if (!creator) return null;
  return prisma.agent.findFirst({
    where: { id: agentId, creatorId: creator.id },
  });
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const creator = await getCreatorSession();
  if (!creator) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const agent = await assertOwner(id);
  if (!agent) return Response.json({ error: "Not found" }, { status: 404 });

  if (agent.creditBalance < 100) {
    return Response.json(
      { error: "Insufficient credits to resume" },
      { status: 400 },
    );
  }

  const model = await resolveCreatorModel(creator.id);
  if (!model) {
    return Response.json(
      {
        error:
          "Configure a default AI model in Settings → Models (or set GROQ_API_KEY / OPENAI_API_KEY on the worker) before activating",
      },
      { status: 400 },
    );
  }

  await prisma.agent.update({
    where: { id },
    data: { status: AgentStatus.ACTIVE, nextCycleAt: new Date() },
  });

  await prisma.agentEvent.create({
    data: {
      agentId: id,
      type: "ACTION_EXECUTED",
      summary: "Agent resumed by creator",
    },
  });

  return Response.json({ ok: true });
}
