#!/usr/bin/env tsx
/**
 * Integration checks for x402 marketplace (run with facilitator + capabilities-server up).
 */
import { prisma } from "@immortal/db";
import { decryptAgentSecretKey } from "../packages/agent-runtime/src/agent-crypto";
import { signAndSubmitDeploy } from "../packages/agent-runtime/src/casper-sign";
import {
  executePurchaseCapability,
} from "../packages/agent-tools/src/actions";
import { listMarketplace } from "../packages/agent-tools/src/marketplace";
import { callCsprTradeMcp } from "../packages/agent-tools/src/cspr-trade-mcp";
import { ensureAgentSkills } from "../packages/agent-tools/src/skills";
import { normalizeCasperPublicKey } from "../packages/agent-tools/src/casper-data";

const AGENT_ID = process.argv[2] ?? "cd5654e229b3f255";
const FACILITATOR = process.env.FACILITATOR_URL ?? "http://localhost:4022";
const CAPABILITIES = process.env.CAPABILITIES_SERVER_URL ?? "http://localhost:4021";

async function assertOk(label: string, ok: boolean, detail?: string) {
  if (!ok) throw new Error(`${label} failed${detail ? `: ${detail}` : ""}`);
  console.log(`✓ ${label}`);
}

async function buildCtx(agentId: string) {
  const agent = await prisma.agent.findFirst({ where: { id: agentId } });
  if (!agent) throw new Error(`Agent ${agentId} not found`);
  await ensureAgentSkills(agent.skillsPath);
  const secretKeyPem = decryptAgentSecretKey(agent.encryptedSecretKey);
  return {
    agent,
    ctx: {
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
    },
  };
}

async function main() {
  console.log("\n=== x402 marketplace integration suite ===\n");

  for (const [name, url] of [
    ["facilitator", `${FACILITATOR}/health`],
    ["capabilities-server", `${CAPABILITIES}/health`],
  ] as const) {
    const res = await fetch(url);
    await assertOk(`${name} health`, res.ok, await res.text());
  }

  const { agent, ctx } = await buildCtx(AGENT_ID);
  const pk = normalizeCasperPublicKey(agent.operatingPublicKey);
  const asset =
    process.env.X402_ASSET_PACKAGE ??
    "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e";

  const balRaw = await callCsprTradeMcp("get_token_balance", { token: asset }, pk);
  const row = Array.isArray(balRaw) ? balRaw[0] : null;
  const wcspr = (row as { balanceFormatted?: string })?.balanceFormatted ?? "0";
  console.log(`Agent WCSPR balance: ${wcspr}`);
  await assertOk("agent has WCSPR", parseFloat(wcspr) >= 0.1, `balance=${wcspr}`);

  const browse = await listMarketplace(agent.domain);
  await assertOk("list_marketplace", Array.isArray(browse) && browse.length > 0);
  console.log(`  listings for ${agent.domain}:`, browse.length);

  const blocked = await executePurchaseCapability(
    ctx,
    "ecosystem-research",
    "suite negative test",
  );
  await assertOk(
    "domain guard blocks ecosystem-research for DEFI agent",
    blocked.ok === false && String(blocked.error).includes("domain"),
    JSON.stringify(blocked),
  );

  const purchase = await executePurchaseCapability(
    ctx,
    "defi-alpha",
    "x402 integration suite",
  );
  if (!purchase.ok) {
    console.error(purchase);
    process.exit(1);
  }
  await assertOk("purchase_capability defi-alpha", true);
  console.log("  skillPath:", purchase.skillPath);
  console.log("  txHash:", purchase.txHash ?? "(none)");
  console.log("  explorer:", purchase.explorerUrl ?? "(none)");

  const unpaid = await fetch(`${CAPABILITIES}/api/capabilities/token-snapshot`, {
    headers: { Accept: "application/json" },
  });
  await assertOk("402 without payment", unpaid.status === 402);

  console.log("\n=== all checks passed ===\n");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
