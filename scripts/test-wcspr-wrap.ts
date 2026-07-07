#!/usr/bin/env tsx
import { prisma } from "@immortal/db";
import { decryptAgentSecretKey } from "../packages/agent-runtime/src/agent-crypto";
import { signAndSubmitDeploy } from "../packages/agent-runtime/src/casper-sign";
import { normalizeCasperPublicKey } from "../packages/agent-tools/src/casper-data";
import { callCsprTradeMcp } from "../packages/agent-tools/src/cspr-trade-mcp";
import { buildX402WcsprWrapDeploy } from "../packages/agent-tools/src/wcspr-wrap";

const agentId = process.argv[2] ?? "cd5654e229b3f255";
const amountCspr = process.argv[3] ?? "0.3";

async function main() {
  const agent = await prisma.agent.findFirst({ where: { id: agentId } });
  if (!agent) throw new Error(`Agent ${agentId} not found`);

  const pem = decryptAgentSecretKey(agent.encryptedSecretKey);
  const pk = normalizeCasperPublicKey(agent.operatingPublicKey);
  const assetHash = (
    process.env.X402_ASSET_PACKAGE ??
    "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e"
  ).replace(/^hash-/, "");

  const before = await callCsprTradeMcp(
    "get_token_balance",
    { token: assetHash },
    pk,
  );
  console.log("WCSPR before:", before);

  const json = await buildX402WcsprWrapDeploy({
    publicKeyHex: pk,
    amountCspr,
  });

  console.log(`Wrapping ${amountCspr} CSPR via pre_deposit session...`);
  const res = await signAndSubmitDeploy({ secretKeyPem: pem, unsignedDeployJson: json });
  console.log("Submit ok:", res.txHash);

  const after = await callCsprTradeMcp(
    "get_token_balance",
    { token: assetHash },
    pk,
  );
  console.log("WCSPR after:", after);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
