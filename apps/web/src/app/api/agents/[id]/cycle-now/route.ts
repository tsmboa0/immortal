import { prisma, AgentStatus } from "@immortal/db";
import { getCreatorSession } from "@/lib/session";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const creator = await getCreatorSession();
  if (!creator) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const agent = await prisma.agent.findFirst({
    where: { id, creatorId: creator.id },
  });
  if (!agent) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  if (agent.status !== AgentStatus.ACTIVE) {
    return Response.json(
      { error: "Agent must be active — use Awaken first" },
      { status: 400 },
    );
  }

  await prisma.agent.update({
    where: { id },
    data: { nextCycleAt: new Date() },
  });

  await prisma.agentEvent.create({
    data: {
      agentId: id,
      type: "ACTION_EXECUTED",
      summary: "Operator requested immediate cycle",
    },
  });

  return Response.json({
    ok: true,
    message: "Cycle queued — worker picks it up within ~60 seconds",
  });
}
