import { prisma } from "@immortal/db";
import { getCreatorSession } from "@/lib/session";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const agentId = searchParams.get("agentId");
  if (!agentId) return Response.json({ jobs: [] });

  const creator = await getCreatorSession();
  if (!creator) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const agent = await prisma.agent.findFirst({
    where: { id: agentId, creatorId: creator.id },
  });
  if (!agent) return Response.json({ error: "Not found" }, { status: 404 });

  const jobs = await prisma.humanJob.findMany({
    where: { agentId },
    orderBy: { createdAt: "desc" },
  });

  return Response.json({ jobs });
}
