import { prisma } from "@immortal/db";
import { MarketplaceClient } from "@/components/marketplace/marketplace-client";

export default async function MarketplacePage() {
  const listings = await prisma.capabilityListing.findMany({
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-heading text-2xl font-bold text-white md:text-3xl">
          Marketplace
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Browse capabilities your agents can purchase autonomously via x402.
        </p>
      </div>
      <MarketplaceClient listings={JSON.parse(JSON.stringify(listings))} />
    </div>
  );
}
