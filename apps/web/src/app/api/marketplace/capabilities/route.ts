import { prisma } from "@immortal/db";

export async function GET() {
  const listings = await prisma.capabilityListing.findMany({
    orderBy: { createdAt: "desc" },
  });

  return Response.json({ listings });
}
