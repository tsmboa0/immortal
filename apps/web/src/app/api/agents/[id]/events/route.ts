import { prisma } from "@immortal/db";
import { getCreatorSession } from "@/lib/session";

const DEFAULT_LIMIT = 15;
const MAX_LIMIT = 50;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const creator = await getCreatorSession();
  if (!creator) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const agent = await prisma.agent.findFirst({
    where: { id, creatorId: creator.id },
    select: { id: true },
  });
  if (!agent) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(5, Number.parseInt(searchParams.get("limit") ?? String(DEFAULT_LIMIT), 10) || DEFAULT_LIMIT),
  );
  const skip = (page - 1) * limit;

  const [events, total] = await Promise.all([
    prisma.agentEvent.findMany({
      where: { agentId: id },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit + 1,
      select: {
        id: true,
        type: true,
        summary: true,
        txHash: true,
        createdAt: true,
        payload: true,
      },
    }),
    prisma.agentEvent.count({ where: { agentId: id } }),
  ]);

  const hasMore = events.length > limit;
  const pageEvents = events
    .slice(0, limit)
    .filter((event) => {
      const payload = event.payload;
      return !(
        payload &&
        typeof payload === "object" &&
        (payload as Record<string, unknown>)._analyticsBaseline === true
      );
    });

  return Response.json({
    events: pageEvents.map((e) => ({
      id: e.id,
      type: e.type,
      summary: e.summary,
      txHash: e.txHash,
      createdAt: e.createdAt.toISOString(),
    })),
    page,
    limit,
    total,
    hasMore,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
}
