import { cookies } from "next/headers";
import { prisma } from "@immortal/db";

export async function getCreatorSession() {
  const cookieStore = await cookies();
  const creatorId = cookieStore.get("creatorId")?.value;
  if (!creatorId) return null;

  return prisma.creator.findUnique({
    where: { id: creatorId },
    include: { agents: { orderBy: { createdAt: "desc" } } },
  });
}
