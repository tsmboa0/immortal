import type { AgentDomain } from "@immortal/db";
import {
  fetchAuctionMetrics,
  fetchRatesSummary,
  fetchTopValidators,
} from "./cspr-cloud";
import {
  fetchNonCoreTokens,
  fetchPairSummaries,
  fetchScsprReverseQuote,
  fetchScsprSwapQuote,
} from "./cspr-trade-scan";

export interface AgentContext {
  agentId: string;
  domain: AgentDomain;
  mission: string;
  operatingPublicKey: string;
}

export interface Opportunity {
  id: string;
  title: string;
  description: string;
  domain: AgentDomain;
  confidence: number;
  estimatedProfit?: string;
  source: string;
  payload?: Record<string, unknown>;
}

export interface OpportunityScanner {
  id: string;
  domains: AgentDomain[];
  scan(ctx: AgentContext): Promise<Opportunity[]>;
}

export function getScannersForDomain(domain: AgentDomain): OpportunityScanner[] {
  return allScanners.filter((s) => s.domains.includes(domain));
}

const csprCloudScanner: OpportunityScanner = {
  id: "cspr-cloud-yield",
  domains: ["DEFI", "TRADER", "RESEARCH"],
  async scan(ctx) {
    const [metrics, validators, rates] = await Promise.all([
      fetchAuctionMetrics(),
      fetchTopValidators(3),
      fetchRatesSummary(),
    ]);

    const out: Opportunity[] = [];
    if (metrics) {
      out.push({
        id: `auction-${metrics.currentEraId}`,
        title: "Network staking yield context",
        description: `Era ${metrics.currentEraId}: ${metrics.activeValidatorNumber} active validators, ${metrics.totalActiveEraStakeCspr.toFixed(0)} CSPR staked network-wide`,
        domain: ctx.domain,
        confidence: 0.62,
        source: "cspr-cloud",
        payload: metrics as unknown as Record<string, unknown>,
      });
    }

    if (validators.length > 0) {
      const top = validators[0];
      out.push({
        id: `validator-${top.publicKey.slice(0, 12)}`,
        title: "Top validator delegation signal",
        description: `Leading validator fee ${top.fee}% — ${top.delegatorsNumber} delegators, ${top.networkShare.toFixed(1)}% network share`,
        domain: ctx.domain,
        confidence: 0.58,
        source: "cspr-cloud",
        payload: { validators },
      });
    }

    if (rates && rates.count > 0) {
      out.push({
        id: `rates-${rates.count}`,
        title: "Indexed token rate feed",
        description: `${rates.count} token rates on testnet (${rates.symbols.slice(0, 5).join(", ")}${rates.symbols.length > 5 ? "…" : ""})`,
        domain: ctx.domain,
        confidence: 0.55,
        source: "cspr-cloud",
        payload: rates as unknown as Record<string, unknown>,
      });
    }

    return out;
  },
};

const defiLpScanner: OpportunityScanner = {
  id: "defi-lp-pairs",
  domains: ["DEFI"],
  async scan(ctx) {
    const pairs = await fetchPairSummaries(8);
    if (pairs.length === 0) return [];

    const scsprPairs = pairs.filter(
      (p) =>
        p.token0.toUpperCase() === "sCSPR" ||
        p.token1.toUpperCase() === "sCSPR",
    );

    const out: Opportunity[] = [
      {
        id: `lp-scan-${Date.now()}`,
        title: "LP pool scan",
        description: `${pairs.length} active pools — evaluate fees vs IL before add-liquidity`,
        domain: ctx.domain,
        confidence: 0.64,
        source: "cspr-trade",
        payload: { pairs: pairs.slice(0, 5) },
      },
    ];

    if (scsprPairs.length > 0) {
      const p = scsprPairs[0];
      out.push({
        id: `lp-scspr-${p.pairHash.slice(0, 10)}`,
        title: "sCSPR liquidity pool",
        description: `Pool ${p.token0}/${p.token1} — candidate for yield after liquid staking allocation`,
        domain: ctx.domain,
        confidence: 0.68,
        source: "cspr-trade",
        payload: { pair: p },
      });
    }

    return out;
  },
};

const scsprArbScanner: OpportunityScanner = {
  id: "scspr-yield",
  domains: ["DEFI", "TRADER"],
  async scan(ctx) {
    const [forward, reverse] = await Promise.all([
      fetchScsprSwapQuote("1"),
      fetchScsprReverseQuote("1"),
    ]);

    const out: Opportunity[] = [];
    if (forward?.amountOut) {
      const outLabel =
        forward.amountOutFormatted ??
        forward.amountOut;
      out.push({
        id: "scspr-mint-quote",
        title: "CSPR → sCSPR liquid staking exposure",
        description: `1 CSPR → ${outLabel} sCSPR on CSPR.trade${forward.priceImpact != null ? ` (${forward.priceImpact.toFixed(2)}% impact)` : ""}`,
        domain: ctx.domain,
        confidence: 0.7,
        estimatedProfit: "Staking yield via sCSPR exchange-rate drift",
        source: "cspr-trade",
        payload: { forward },
      });
    }

    if (forward && reverse) {
      const reverseLabel =
        reverse.amountOutFormatted ?? reverse.amountOut;
      const outAmt = Number(reverseLabel);
      if (Number.isFinite(outAmt) && outAmt > 1.001) {
        out.push({
          id: "scspr-roundtrip",
          title: "sCSPR / CSPR spread",
          description: `Round-trip 1 sCSPR → ${reverseLabel} CSPR — check vs Wise exchange rate for arb`,
          domain: ctx.domain,
          confidence: 0.6,
          source: "cspr-trade",
          payload: { forward, reverse },
        });
      }
    }

    return out;
  },
};

const deltaPerpsScanner: OpportunityScanner = {
  id: "delta-perps",
  domains: ["TRADER", "DEFI"],
  async scan(ctx) {
    return [
      {
        id: `delta-${Date.now()}`,
        title: "Casper Delta WCSPR perps",
        description:
          "Long/short WCSPR on testnet — use agent_execute_delta_open (small size). Acquire WCSPR via CSPR.trade or wrap.",
        domain: ctx.domain,
        confidence: 0.58,
        source: "casper-delta",
      },
    ];
  },
};

const guruPredictScanner: OpportunityScanner = {
  id: "guru-predictions",
  domains: ["TRADER", "RESEARCH", "DEFI"],
  async scan(ctx) {
    try {
      const res = await fetch(
        "https://api.testnet.cspr.guru/markets/active?pageSize=3&currentPage=1",
      );
      if (!res.ok) {
        return [];
      }
      const body = (await res.json()) as {
        data?: Array<{ id: number; title: string; odds?: string[] }>;
      };
      const markets = body.data ?? [];
      if (markets.length === 0) return [];

      const top = markets[0];
      const marketId = top.marketId ?? (top as { id?: number }).id;
      if (!marketId) return [];
      return [
        {
          id: `guru-${marketId}`,
          title: "CSPR.guru prediction market",
          description: `"${top.title}" — use guru_list_markets / agent_execute_predict (outcome 0-${Math.max(0, (top.odds?.length ?? 2) - 1)})`,
          domain: ctx.domain,
          confidence: 0.57,
          source: "cspr-guru",
          payload: { market: { ...top, marketId } },
        },
      ];
    } catch {
      return [];
    }
  },
};

const traderSpreadScanner: OpportunityScanner = {
  id: "trader-spreads",
  domains: ["TRADER"],
  async scan(ctx) {
    const pairs = await fetchPairSummaries(6);
    const memecoinPairs = pairs.filter(
      (p) =>
        !["CSPR", "WCSPR", "sCSPR", "WUSDT"].includes(p.token0.toUpperCase()) ||
        !["CSPR", "WCSPR", "sCSPR", "WUSDT"].includes(p.token1.toUpperCase()),
    );

    if (memecoinPairs.length === 0) {
      return [
        {
          id: `trade-quote-${Date.now()}`,
          title: "Quote comparison window",
          description: "Compare cspr_trade_get_quote across pairs before rebalancing within spend caps",
          domain: ctx.domain,
          confidence: 0.62,
          source: "cspr-trade",
        },
      ];
    }

    const p = memecoinPairs[0];
    return [
      {
        id: `memecoin-${p.token0}-${p.token1}`,
        title: "Memecoin pair volatility",
        description: `Active pair ${p.token0}/${p.token1} — run analyze_trade before size`,
        domain: ctx.domain,
        confidence: 0.58,
        source: "cspr-trade",
        payload: { pair: p },
      },
    ];
  },
};

const launchSnipeScanner: OpportunityScanner = {
  id: "launch-snipe",
  domains: ["TRADER", "DEFI", "FOUNDER"],
  async scan(ctx) {
    const tokens = await fetchNonCoreTokens();
    if (tokens.length === 0) return [];

    const sample = tokens.slice(0, 4);
    return [
      {
        id: `new-tokens-${sample.length}`,
        title: "Testnet token launch activity",
        description: `${tokens.length} non-core tokens tradable — ${sample.map((t) => t.symbol).join(", ")}. Watch get_tokens for new listings to snipe early on CSPR.trade`,
        domain: ctx.domain,
        confidence: 0.56,
        source: "cspr-trade",
        payload: { tokens: sample },
      },
    ];
  },
};

const rwaIntelScanner: OpportunityScanner = {
  id: "rwa-intel",
  domains: ["RESEARCH", "FOUNDER", "DEFI"],
  async scan(ctx) {
    return [
      {
        id: `rwa-intel-${Date.now()}`,
        title: "RWA ecosystem monitor",
        description:
          "Parking Blox MVP and Wise RWA vaults are mainnet-first — use fetch_news + casper-rwa-intel skill for intel; on-chain RWA trades on testnet are limited",
        domain: ctx.domain,
        confidence: 0.65,
        source: "ecosystem",
      },
    ];
  },
};

const researchScanner: OpportunityScanner = {
  id: "research-intel",
  domains: ["RESEARCH"],
  async scan(ctx) {
    return [
      {
        id: `research-${Date.now()}`,
        title: "Marketplace intel available",
        description: "Purchase defi-alpha or ecosystem-research capabilities when mission-aligned",
        domain: ctx.domain,
        confidence: 0.6,
        source: "marketplace",
      },
    ];
  },
};

const founderScanner: OpportunityScanner = {
  id: "founder-gaps",
  domains: ["FOUNDER"],
  async scan(ctx) {
    const tokens = await fetchNonCoreTokens();
    return [
      {
        id: `founder-launch-${Date.now()}`,
        title: "Token launch ecosystem",
        description: tokens.length
          ? `${tokens.length} community tokens on testnet DEX — Ghostminter launches graduate to CSPR.trade`
          : "Consider lightweight Odra utilities or token launches on testnet",
        domain: ctx.domain,
        confidence: 0.52,
        source: "ecosystem",
        payload: { tokenCount: tokens.length },
      },
    ];
  },
};

const allScanners: OpportunityScanner[] = [
  csprCloudScanner,
  defiLpScanner,
  scsprArbScanner,
  deltaPerpsScanner,
  guruPredictScanner,
  traderSpreadScanner,
  launchSnipeScanner,
  rwaIntelScanner,
  researchScanner,
  founderScanner,
];

export async function scanOpportunities(ctx: AgentContext): Promise<Opportunity[]> {
  const scanners = getScannersForDomain(ctx.domain);
  const results = await Promise.all(scanners.map((s) => s.scan(ctx)));
  return results
    .flat()
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 12);
}

export function formatOpportunitiesForPrompt(
  opportunities: Opportunity[],
  max = 5,
): string {
  if (opportunities.length === 0) {
    return "Pre-cycle scan found no ranked opportunities — run scan_opportunities or fetch_news.";
  }

  return opportunities
    .slice(0, max)
    .map(
      (o, i) =>
        `${i + 1}. [${Math.round(o.confidence * 100)}%] ${o.title}: ${o.description}${o.estimatedProfit ? ` (${o.estimatedProfit})` : ""}`,
    )
    .join("\n");
}

export async function buildDefiAlphaMarkdown(): Promise<string> {
  const [pairs, quote, metrics, tokens] = await Promise.all([
    fetchPairSummaries(5),
    fetchScsprSwapQuote("10"),
    fetchAuctionMetrics(),
    fetchNonCoreTokens(),
  ]);

  const lines = [
    "# DeFi Alpha (Testnet)",
    "",
    `_Generated ${new Date().toISOString()}_`,
    "",
    "## Liquid staking",
    quote
      ? `- 10 CSPR → ${quote.amountOutFormatted ?? quote.amountOut} sCSPR via CSPR.trade${quote.priceImpact != null ? ` (${quote.priceImpact.toFixed(2)}% impact)` : ""}`
      : "- CSPR → sCSPR quotes unavailable — check cspr_trade_get_quote",
    "- Native stake/unstake via Wise Lending contracts when mission requires true staking (see wise-lending.md)",
    "",
    "## LP pools",
  ];

  if (pairs.length === 0) {
    lines.push("- No pairs returned — prefer quote-only until liquidity confirmed");
  } else {
    for (const p of pairs) {
      lines.push(`- ${p.token0}/${p.token1} (pool ${p.pairHash.slice(0, 10)}…)`);
    }
    lines.push("- Use optimal_liquidity_amounts before build_add_liquidity");
  }

  lines.push("", "## Network yield");
  if (metrics) {
    lines.push(
      `- Era ${metrics.currentEraId}: ${metrics.activeValidatorNumber} validators, ~${metrics.totalActiveEraStakeCspr.toFixed(0)} CSPR staked`,
    );
  } else {
    lines.push("- Auction metrics unavailable — set CASPER_CLOUD_API_KEY");
  }

  lines.push("", "## Launch / snipe watch");
  lines.push(
    tokens.length
      ? `- ${tokens.length} non-core tokens listed: ${tokens.slice(0, 6).map((t) => t.symbol).join(", ")}`
      : "- No memecoin tokens detected",
  );

  lines.push(
    "",
    "## Guardrails",
    "- Testnet liquidity is thin — analyze_trade before size",
    "- Respect spend caps; prefer small rebalances first",
  );

  return lines.join("\n");
}

export async function buildTokenSnapshotMarkdown(): Promise<string> {
  const [rates, metrics] = await Promise.all([
    fetchRatesSummary(),
    fetchAuctionMetrics(),
  ]);

  const lines = [
    "# Token Snapshot (Testnet)",
    "",
    `_Generated ${new Date().toISOString()}_`,
    "",
  ];

  if (rates) {
    lines.push(
      `## Rates`,
      `- ${rates.count} indexed token rates`,
      `- Sample: ${rates.symbols.slice(0, 8).join(", ") || "none"}`,
    );
  } else {
    lines.push("## Rates", "- Unavailable — CASPER_CLOUD_API_KEY not set");
  }

  lines.push("");
  if (metrics) {
    lines.push(
      "## Delegation context",
      `- Era ${metrics.currentEraId}`,
      `- ${metrics.activeValidatorNumber} active validators`,
      `- Use get_validators / get_auction_metrics tools for live data`,
    );
  }

  return lines.join("\n");
}

export {
  fetchAuctionMetrics,
  fetchRatesSummary,
  fetchTopValidators,
} from "./cspr-cloud";
export {
  fetchPairSummaries,
  fetchNonCoreTokens,
  fetchScsprSwapQuote,
} from "./cspr-trade-scan";
