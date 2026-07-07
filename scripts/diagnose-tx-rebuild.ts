/**
 * Compare MCP unsigned swap vs after prepareTransaction rebuild.
 */
import { createHash } from "crypto";
import { prisma } from "@immortal/db";
import {
  callCsprTradeMcp,
  extractUnsignedDeployFromMcpResult,
} from "@immortal/agent-tools";
import { prepareTransaction } from "../packages/agent-runtime/src/casper-sign";

function hashModuleBytes(txJson: unknown): string | null {
  const walk = (obj: unknown): string | null => {
    if (!obj || typeof obj !== "object") return null;
    const r = obj as Record<string, unknown>;
    if (typeof r.module_bytes === "string") {
      return createHash("sha256").update(r.module_bytes).digest("hex");
    }
    for (const v of Object.values(r)) {
      const h = walk(v);
      if (h) return h;
    }
    return null;
  };
  return walk(txJson);
}

function findChainName(obj: unknown): string | undefined {
  if (!obj || typeof obj !== "object") return undefined;
  const r = obj as Record<string, unknown>;
  if (typeof r.chain_name === "string") return r.chain_name;
  if (typeof r.chainName === "string") return r.chainName;
  for (const v of Object.values(r)) {
    const c = findChainName(v);
    if (c) return c;
  }
  return undefined;
}

async function main() {
  const agentId = process.argv[2] ?? "cd5654e229b3f255";
  const amount = process.argv[3] ?? "1";

  const agent = await prisma.agent.findFirst({ where: { id: agentId } });
  if (!agent) throw new Error("agent not found");

  const build = await callCsprTradeMcp(
    "build_swap",
    {
      token_in: "CSPR",
      token_out: "sCSPR",
      amount,
      type: "exact_in",
      slippage_bps: 100,
      deadline_minutes: 20,
      sender_public_key: agent.operatingPublicKey,
    },
    agent.operatingPublicKey,
  );

  const unsignedJson = extractUnsignedDeployFromMcpResult(build);
  const rawParsed = JSON.parse(unsignedJson);

  console.log("MCP chain:", findChainName(rawParsed));
  console.log(
    "MCP testnet router:",
    unsignedJson.includes(
      "04a11a367e708c52557930c4e9c1301f4465100d1b1b6d0a62b48d3e32402867",
    ),
  );
  console.log(
    "MCP mainnet router:",
    unsignedJson.includes(
      "1dbac65585475fec53e5b1f9110923c8d232921702097e83105b36751d682186",
    ),
  );
  console.log("MCP module_bytes hash:", hashModuleBytes(rawParsed));
  console.log("MCP JSON length:", unsignedJson.length);

  const prepared = prepareTransaction(unsignedJson);
  const preparedJson = prepared.toJSON();

  console.log("\nAfter prepareTransaction:");
  console.log("chain:", findChainName(preparedJson));
  console.log("module_bytes hash:", hashModuleBytes(preparedJson));
  console.log(
    "hashes match:",
    hashModuleBytes(rawParsed) === hashModuleBytes(preparedJson),
  );

  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect().catch(() => {});
  process.exit(1);
});
