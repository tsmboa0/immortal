import { prisma, AgentStatus } from "@immortal/db";
import { getCreatorSession } from "@/lib/session";

async function assertOwner(agentId: string) {
  const creator = await getCreatorSession();
  if (!creator) return null;
  const agent = await prisma.agent.findFirst({
    where: { id: agentId, creatorId: creator.id },
  });
  return agent;
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const agent = await assertOwner(id);
  if (!agent) return Response.json({ error: "Unauthorized" }, { status: 401 });

  await prisma.agent.update({
    where: { id },
    data: { status: AgentStatus.PAUSED },
  });

  await prisma.agentEvent.create({
    data: {
      agentId: id,
      type: "ACTION_EXECUTED",
      summary: "Agent paused by creator",
    },
  });

  return Response.json({ ok: true });
}
