import { prisma } from "@immortal/db";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const agent = await prisma.agent.findUnique({ where: { id } });
  if (!agent) return Response.json({ error: "Not found" }, { status: 404 });

  const metadata = {
    name: agent.name,
    domain: agent.domain.toLowerCase(),
    capabilities: agent.capabilities,
    version: 1,
    platform: "immortal",
  };

  return Response.json(metadata);
}
