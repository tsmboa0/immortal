import { prisma } from "@immortal/db";
import { fetchAgentPortfolio } from "@immortal/agent-tools";
import { getCreatorSession } from "@/lib/session";

export async function GET(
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
    select: { operatingPublicKey: true },
  });
  if (!agent) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const portfolio = await fetchAgentPortfolio(agent.operatingPublicKey);
    return Response.json({ portfolio });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to load portfolio",
      },
      { status: 502 },
    );
  }
}
