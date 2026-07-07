import { prisma } from "@immortal/db";

export async function listMarketplace(domain?: string) {
  const listings = await prisma.capabilityListing.findMany({
    orderBy: { createdAt: "desc" },
  });

  const filtered = domain
    ? listings.filter((l) =>
        l.domains.some((d) => d.toLowerCase() === domain.toLowerCase()),
      )
    : listings;

  return filtered.map((l) => ({
    id: l.id,
    name: l.name,
    description: l.description,
    category: l.category,
    priceHint: l.priceHint,
    domains: l.domains,
    verified: l.verified,
    endpoint: `${l.baseUrl}${l.endpoint}`,
  }));
}

export async function getMarketplaceListing(listingId: string) {
  const listing = await prisma.capabilityListing.findUnique({
    where: { id: listingId },
  });
  if (!listing) return { error: "Listing not found" };
  return {
    id: listing.id,
    name: listing.name,
    description: listing.description,
    category: listing.category,
    priceHint: listing.priceHint,
    domains: listing.domains,
    verified: listing.verified,
    endpoint: `${listing.baseUrl}${listing.endpoint}`,
  };
}
