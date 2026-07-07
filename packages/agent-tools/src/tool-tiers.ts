import type { AgentDomain } from "@immortal/db";
import type { AgentToolContext } from "./types";
import { shouldEnableCsprTradeTools } from "./cspr-trade-langchain";

export type CoreToolName =
  | "get_wallet_balance"
  | "get_portfolio"
  | "read_skill"
  | "list_marketplace"
  | "fetch_news"
  | "get_indexed_rates_summary"
  | "get_auction_metrics"
  | "get_validators"
  | "scan_opportunities"
  | "purchase_capability"
  | "post_bounty";

const COMMON: CoreToolName[] = ["get_wallet_balance", "read_skill"];

const DOMAIN_CORE: Record<AgentDomain, CoreToolName[]> = {
  DEFI: [...COMMON, "get_indexed_rates_summary", "purchase_capability"],
  TRADER: [...COMMON, "fetch_news", "purchase_capability"],
  RESEARCH: [
    ...COMMON,
    "fetch_news",
    "get_validators",
    "get_auction_metrics",
    "list_marketplace",
    "purchase_capability",
  ],
  FOUNDER: [
    ...COMMON,
    "fetch_news",
    "list_marketplace",
    "purchase_capability",
  ],
  CREATOR: [...COMMON, "fetch_news", "list_marketplace", "post_bounty"],
};

/** CSPR.trade MCP tool names exposed per domain (observe + act combined). */
const DEFI_CSPR = new Set([
  "get_quote",
  "get_tokens",
  "get_pairs",
  "get_token_balance",
  "get_native_cspr_balance",
  "get_liquidity_positions",
  "optimal_liquidity_amounts",
  "build_swap",
  "build_approve_token",
  "build_add_liquidity",
  "build_remove_liquidity",
]);

const TRADER_CSPR = new Set([
  "get_quote",
  "get_tokens",
  "get_pairs",
  "get_token_balance",
  "analyze_trade",
  "estimate_price_impact",
  "build_swap",
  "build_approve_token",
]);

const MINIMAL_CSPR = new Set([
  "get_quote",
  "get_token_balance",
  "build_swap",
  "build_approve_token",
]);

/** Autonomous / full DEX surface — not used for dashboard operator chat. */
const OPERATOR_CSPR = new Set([
  "get_quote",
  "get_tokens",
  "get_pairs",
  "get_token_balance",
  "get_native_cspr_balance",
  "get_liquidity_positions",
  "analyze_trade",
  "estimate_price_impact",
  "optimal_liquidity_amounts",
  "build_swap",
  "build_approve_token",
  "build_add_liquidity",
  "build_remove_liquidity",
]);

/** Operator chat — quote-only MCP; execution uses operator_execute_* one-shots. */
export const OPERATOR_CHAT_ACTION_MCP = new Set(["get_quote"]);

export function getAutonomousCoreToolNames(
  domain: AgentDomain,
  options?: { preCycleScanDone?: boolean },
): CoreToolName[] {
  const base = [...DOMAIN_CORE[domain]];
  if (!options?.preCycleScanDone) {
    base.unshift("scan_opportunities");
  }
  return base;
}

/** x402 marketplace tools exposed in operator chat when marketplace capability is on. */
export function getOperatorMarketplaceToolNames(
  domain: AgentDomain,
): CoreToolName[] {
  const tools: CoreToolName[] = ["list_marketplace"];
  if (domain !== "CREATOR") {
    tools.push("purchase_capability");
  }
  return tools;
}

/** Core read tools for operator chat when preload is disabled (legacy / tests). */
export function getOperatorCoreToolNames(
  domain: AgentDomain,
  options?: { preloadDone?: boolean },
): CoreToolName[] {
  if (options?.preloadDone) return domain === "CREATOR" ? ["post_bounty"] : [];
  const base: CoreToolName[] = [
    "get_wallet_balance",
    "get_portfolio",
    "scan_opportunities",
  ];
  if (domain === "CREATOR") base.push("post_bounty");
  return base;
}

export function getOperatorCsprMcpNames(options?: {
  preloadDone?: boolean;
}): Set<string> {
  if (options?.preloadDone) return OPERATOR_CHAT_ACTION_MCP;
  return OPERATOR_CSPR;
}

export function getAutonomousCsprMcpNames(
  ctx: AgentToolContext,
): Set<string> | null {
  if (!shouldEnableCsprTradeTools(ctx)) return null;

  const domain = ctx.domain.toUpperCase();
  if (domain === "DEFI") return DEFI_CSPR;
  if (domain === "TRADER") return TRADER_CSPR;
  return MINIMAL_CSPR;
}

/** Max chars returned from read_skill during autonomous cycles. */
export const AUTONOMOUS_SKILL_MAX_CHARS = 1_200;

/** Default news article cap for autonomous cycles. */
export const AUTONOMOUS_NEWS_LIMIT = 4;

/** Operator chat — skills are not loaded in dashboard chat (see system prompt). */
export const OPERATOR_SKILL_MAX_CHARS = 1_500;
export const OPERATOR_NEWS_LIMIT = 8;

/** Max ReAct graph steps for dashboard operator chat (swap/LP or list + purchase). */
export const OPERATOR_CHAT_MAX_STEPS = 10;

/** Prior turns sent to the operator chat LLM. */
export const OPERATOR_CHAT_HISTORY_TURNS = 4;
