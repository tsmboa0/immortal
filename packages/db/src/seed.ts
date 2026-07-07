#!/usr/bin/env tsx
import { prisma } from "@immortal/db";

const capabilitiesBaseUrl =
  process.env.CAPABILITIES_SERVER_URL ?? "http://localhost:4021";

const payee =
  process.env.X402_PAYEE_ADDRESS ??
  "001857b576e2247b68d5bb0dbb6cd70361b056262d0a64d7ded1cdc7326954e344";

const listings = [
  {
    id: "token-snapshot",
    name: "Token snapshot",
    description: "CSPR.cloud indexed token rates and transfer signals for Testnet",
    category: "research",
    baseUrl: capabilitiesBaseUrl,
    endpoint: "/api/capabilities/token-snapshot",
    priceHint: "~0.10 WCSPR",
    providerPayee: payee,
    domains: ["defi", "trader", "research"],
    verified: true,
  },
  {
    id: "defi-alpha",
    name: "DeFi alpha brief",
    description: "Curated DeFi opportunity summary saved as agent skill markdown",
    category: "intelligence",
    baseUrl: capabilitiesBaseUrl,
    endpoint: "/api/capabilities/defi-alpha",
    priceHint: "~0.25 WCSPR",
    providerPayee: payee,
    domains: ["defi", "trader"],
    verified: true,
  },
  {
    id: "ecosystem-research",
    name: "Ecosystem research",
    description: "Research pack for Founder and Research domain agents",
    category: "research",
    baseUrl: capabilitiesBaseUrl,
    endpoint: "/api/capabilities/ecosystem-research",
    priceHint: "~0.15 WCSPR",
    providerPayee: payee,
    domains: ["founder", "research"],
    verified: true,
  },
];

async function main() {
  for (const { id, ...l } of listings) {
    await prisma.capabilityListing.upsert({
      where: { id },
      create: { id, ...l },
      update: l,
    });
  }
  console.log(`Seeded ${listings.length} marketplace listings → ${capabilitiesBaseUrl}`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
