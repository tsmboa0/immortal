#!/usr/bin/env tsx
import { prisma } from "@immortal/db";
import { decryptAgentSecretKey } from "../packages/agent-runtime/src/agent-crypto";
import { executePurchaseCapability } from "../packages/agent-tools/src/actions";
import { ensureAgentSkills } from "../packages/agent-tools/src/skills";
import { signAndSubmitDeploy } from "../packages/agent-runtime/src/casper-sign";

const CAPABILITIES_BASE =
  process.env.CAPABILITIES_SERVER_URL ?? "http://localhost:4021";
const FACILITATOR_URL =
  process.env.FACILITATOR_URL ?? "http://localhost:4022";

async function checkHealth(url: string, label: string) {
  const res = await fetch(`${url}/health`);
  if (!res.ok) {
    throw new Error(`${label} health check failed (${res.status})`);
  }
  console.log(`${label} ok:`, await res.json());
}

async function check402(path: string) {
  const res = await fetch(`${CAPABILITIES_BASE}${path}`, {
    headers: { Accept: "application/json" },
  });
  if (res.status !== 402) {
    const body = await res.text();
    throw new Error(`Expected 402 for ${path}, got ${res.status}: ${body.slice(0, 200)}`);
  }
  console.log(`402 paywall ok: ${path}`);
}

async function main() {
  const listingId = process.argv[2] ?? "defi-alpha";
  const agentId = process.argv[3] ?? "cd5654e229b3f255";

  await checkHealth(FACILITATOR_URL, "facilitator");
  await checkHealth(CAPABILITIES_BASE, "capabilities-server");

  const agent = await prisma.agent.findFirst({ where: { id: agentId } });
  if (!agent) throw new Error(`Agent ${agentId} not found`);

  const listing = await prisma.capabilityListing.findUnique({
    where: { id: listingId },
  });
  if (!listing?.verified) {
    throw new Error(`Listing ${listingId} not found or not verified`);
  }
  await check402(listing.endpoint);

  await ensureAgentSkills(agent.skillsPath);
  const secretKeyPem = decryptAgentSecretKey(agent.encryptedSecretKey);

  const ctx = {
    agentId: agent.id,
    domain: agent.domain,
    mission: agent.mission,
    operatingPublicKey: agent.operatingPublicKey,
    skillsPath: agent.skillsPath,
    capabilities: (agent.capabilities as Record<string, boolean>) ?? {},
    spendCapPerActionMotes: agent.spendCapPerAction,
    operatingReserveMotes: agent.operatingReserveMotes,
    mode: agent.mode,
    agentSecretKeyPem: secretKeyPem,
    signAndSubmit: (unsignedDeployJson: string) =>
      signAndSubmitDeploy({ secretKeyPem, unsignedDeployJson }),
  };

  console.log(`\nPurchasing listing "${listingId}" via x402...\n`);
  const result = await executePurchaseCapability(
    ctx as Parameters<typeof executePurchaseCapability>[0],
    listingId,
    "verify-x402-marketplace script",
  );

  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
