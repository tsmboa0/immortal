/**
 * Direct CSPR → sCSPR swap (no LLM). Usage:
 *   npx tsx scripts/swap-cspr-scspr.ts [agentId] [amountCspr]
 */
import { prisma } from "@immortal/db";
import {
  callCsprTradeMcp,
  extractUnsignedDeployFromMcpResult,
  fetchTreasurySnapshotCspr,
  getCasperExplorerTxUrl,
  treasurySnapshotPayload,
} from "@immortal/agent-tools";
import { decryptAgentSecretKey } from "../packages/agent-runtime/src/agent-crypto";
import { signAndSubmitDeploy } from "../packages/agent-runtime/src/casper-sign";

async function main() {
  const agentId = process.argv[2] ?? "cd5654e229b3f255";
  const amount = process.argv[3] ?? "100";

  const agent = await prisma.agent.findFirst({ where: { id: agentId } });
  if (!agent) {
    console.error("Agent not found:", agentId);
    process.exit(1);
  }

  const pk = agent.operatingPublicKey;
  console.log("Agent:", agent.name, agentId);
  console.log("Wallet:", pk);
  console.log("Swap:", amount, "CSPR → sCSPR");

  const quote = await callCsprTradeMcp(
    "get_quote",
    {
      token_in: "CSPR",
      token_out: "sCSPR",
      amount,
      type: "exact_in",
    },
    pk,
  );
  console.log("Quote:", JSON.stringify(quote, null, 2));

  if (quote && typeof quote === "object" && "error" in (quote as object)) {
    throw new Error(String((quote as { error: unknown }).error));
  }

  const build = await callCsprTradeMcp(
    "build_swap",
    {
      token_in: "CSPR",
      token_out: "sCSPR",
      amount,
      type: "exact_in",
      slippage_bps: 100,
      deadline_minutes: 20,
      sender_public_key: pk,
    },
    pk,
  );

  const unsignedJson = extractUnsignedDeployFromMcpResult(build);
  console.log("Unsigned deploy length:", unsignedJson.length);

  const secretKeyPem = decryptAgentSecretKey(agent.encryptedSecretKey);
  const { txHash, result } = await signAndSubmitDeploy({
    secretKeyPem,
    unsignedDeployJson: unsignedJson,
  });

  console.log("\n✓ Swap submitted");
  console.log("Tx hash:", txHash);
  console.log("Explorer:", getCasperExplorerTxUrl(txHash));
  console.log("Result:", JSON.stringify(result, null, 2).slice(0, 600));

  let treasuryPayload: Record<string, unknown> = {};
  try {
    treasuryPayload = treasurySnapshotPayload(
      await fetchTreasurySnapshotCspr(pk),
    );
  } catch {
    /* optional */
  }

  await prisma.agentEvent.create({
    data: {
      agentId: agent.id,
      type: "ACTION_EXECUTED",
      summary: `Manual swap ${amount} CSPR → sCSPR`,
      txHash,
      payload: {
        channel: "cli_swap_test",
        amount,
        quote,
        result,
        explorerUrl: getCasperExplorerTxUrl(txHash),
        ...treasuryPayload,
      } as object,
    },
  });

  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error("Swap failed:", e);
  await prisma.$disconnect().catch(() => {});
  process.exit(1);
});
