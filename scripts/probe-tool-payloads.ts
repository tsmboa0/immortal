/**
 * Probe tool/API responses — raw vs compact token footprint.
 * Usage: npx tsx scripts/probe-tool-payloads.ts [agentId]
 */
import { prisma } from "@immortal/db";
import { callCsprTradeMcp } from "../packages/agent-tools/src/cspr-trade-mcp";
import { getWalletBalance } from "../packages/agent-tools/src/casper-data";
import {
  getAuctionMetrics,
  getIndexedRatesSummary,
  getValidators,
} from "../packages/agent-tools/src/casper-yield";
import { fetchAgentPortfolio } from "../packages/agent-tools/src/portfolio";
import { runOpportunityScan } from "../packages/agent-tools/src/opportunity-scan";
import { readSkill, ensureAgentSkills } from "../packages/agent-tools/src/skills";
import {
  compactToolResult,
  stringifyCompactResult,
} from "../packages/agent-tools/src/tool-result-compact";

function byteSize(obj: unknown): number {
  return Buffer.byteLength(JSON.stringify(obj), "utf8");
}

const failures: string[] = [];

function assertCompact(
  toolName: string,
  raw: unknown,
  options?: {
    maxCompactBytes?: number;
    minReductionPct?: number;
    compactOptions?: { skillMaxChars?: number };
  },
) {
  const compact = compactToolResult(toolName, raw, options?.compactOptions);
  const rawSize = byteSize(raw);
  const compactSize = byteSize(compact);
  const pct = rawSize > 0 ? Math.round((1 - compactSize / rawSize) * 100) : 0;

  if (options?.maxCompactBytes && compactSize > options.maxCompactBytes) {
    failures.push(
      `${toolName}: compact ${compactSize}B exceeds max ${options.maxCompactBytes}B`,
    );
  }
  if (
    options?.minReductionPct &&
    rawSize > 100 &&
    pct < options.minReductionPct
  ) {
    failures.push(
      `${toolName}: ${pct}% reduction below min ${options.minReductionPct}%`,
    );
  }

  return { compact, rawSize, compactSize, pct };
}

function report(
  name: string,
  raw: unknown,
  toolName: string,
  options?: Parameters<typeof assertCompact>[2],
) {
  const { compact, rawSize, compactSize, pct } = assertCompact(
    toolName,
    raw,
    options,
  );
  console.log(`\n=== ${name} (${toolName}) ===`);
  console.log(`  raw:     ${rawSize} bytes`);
  console.log(`  compact: ${compactSize} bytes (${pct}% reduction)`);
  console.log(`  compact preview:`, stringifyCompactResult(compact).slice(0, 400));
  if (rawSize > compactSize * 2) {
    console.log(
      `  raw keys sample:`,
      Object.keys((raw as object) ?? {}).join(", "),
    );
  }
}

async function main() {
  const agentId = process.argv[2] ?? "cd5654e229b3f255";
  const agent = await prisma.agent.findFirst({ where: { id: agentId } });
  if (!agent) throw new Error("agent not found");

  await ensureAgentSkills(agent.skillsPath);
  const pk = agent.operatingPublicKey;

  report("wallet balance", await getWalletBalance(pk), "get_wallet_balance", {
    maxCompactBytes: 80,
  });
  report("portfolio", await fetchAgentPortfolio(pk), "get_portfolio", {
    minReductionPct: 40,
  });
  report(
    "indexed rates",
    await getIndexedRatesSummary(),
    "get_indexed_rates_summary",
  );
  report("auction metrics", await getAuctionMetrics(), "get_auction_metrics");
  report("validators", await getValidators(3), "get_validators");
  report(
    "opportunity scan",
    await runOpportunityScan({
      agentId: agent.id,
      domain: agent.domain,
      mission: agent.mission,
      operatingPublicKey: pk,
    }).then((opps) => ({ count: opps.length, opportunities: opps })),
    "scan_opportunities",
    { minReductionPct: 50 },
  );

  report(
    "get_quote CSPR→sCSPR",
    await callCsprTradeMcp(
      "get_quote",
      { token_in: "CSPR", token_out: "sCSPR", amount: "1", type: "exact_in" },
      pk,
    ),
    "cspr_trade_get_quote",
    { maxCompactBytes: 200, minReductionPct: 50 },
  );

  report(
    "get_tokens",
    await callCsprTradeMcp("get_tokens", { currency: "USD" }, pk),
    "cspr_trade_get_tokens",
    { minReductionPct: 70 },
  );

  report(
    "get_pairs",
    await callCsprTradeMcp("get_pairs", { page_size: 8 }, pk),
    "cspr_trade_get_pairs",
    { minReductionPct: 80 },
  );

  report(
    "get_token_balance",
    await callCsprTradeMcp("get_token_balance", {}, pk),
    "cspr_trade_get_token_balance",
    { maxCompactBytes: 200, minReductionPct: 50 },
  );

  report(
    "get_liquidity_positions",
    await callCsprTradeMcp("get_liquidity_positions", {}, pk),
    "cspr_trade_get_liquidity_positions",
  );

  report(
    "analyze_trade",
    await callCsprTradeMcp(
      "analyze_trade",
      { token_in: "CSPR", token_out: "sCSPR", amount: "10" },
      pk,
    ),
    "cspr_trade_analyze_trade",
    { maxCompactBytes: 250, minReductionPct: 30 },
  );

  report(
    "read_skill casper-defi-strategies",
    await readSkill(agent.skillsPath, "casper-defi-strategies.md", {
      maxChars: 1200,
    }),
    "read_skill",
    { maxCompactBytes: 1300, compactOptions: { skillMaxChars: 1200 } },
  );

  report(
    "read_skill cached stub",
    {
      path: "casper-defi-strategies.md",
      cached: true,
      note: "Already loaded — use prior content; do not call read_skill again.",
    },
    "read_skill",
    { maxCompactBytes: 150 },
  );

  const { buildOperatorChatTools } = await import(
    "../packages/agent-tools/src/langchain-tools"
  );
  const tools = buildOperatorChatTools({
    agentId: agent.id,
    domain: agent.domain,
    mission: agent.mission,
    operatingPublicKey: pk,
    skillsPath: agent.skillsPath,
    capabilities: (agent.capabilities as Record<string, boolean>) ?? {},
    spendCapPerActionMotes: agent.spendCapPerAction,
    operatingReserveMotes: agent.operatingReserveMotes,
    mode: agent.mode,
    session: {},
    signAndSubmit: async () => ({ txHash: "x", result: {} }),
  }, undefined, { preloadDone: true });
  const schemaBytes = byteSize(
    tools.map((t) => ({ name: t.name, description: t.description })),
  );
  console.log(`\n=== OPERATOR CHAT TOOL SCHEMA (slim) ===`);
  console.log(
    `  ${tools.length} tools, ~${schemaBytes} bytes metadata per LLM turn`,
  );

  if (tools.length > 3) {
    failures.push(`operator tools: ${tools.length} exceeds slim budget of 3`);
  }
  if (schemaBytes > 900) {
    failures.push(`operator schemas: ${schemaBytes}B exceeds 900B budget`);
  }

  if (failures.length > 0) {
    console.error("\n=== ASSERTION FAILURES ===");
    for (const f of failures) console.error(`  ✗ ${f}`);
    process.exitCode = 1;
  } else {
    console.log("\n=== ALL COMPACT ASSERTIONS PASSED ===");
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
