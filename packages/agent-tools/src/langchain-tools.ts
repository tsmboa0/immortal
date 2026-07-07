import { tool, type StructuredToolInterface } from "@langchain/core/tools";
import { z } from "zod";
import type { AgentToolContext, ToolCallLogger } from "./types";
import { listMarketplace } from "./marketplace";
import { readSkill } from "./skills";
import { getWalletBalance } from "./casper-data";
import { fetchAgentPortfolio } from "./portfolio";
import {
  getAuctionMetrics,
  getIndexedRatesSummary,
  getValidators,
} from "./casper-yield";
import { runOpportunityScan } from "./opportunity-scan";
import { fetchNews } from "./news";
import {
  executePurchaseCapability,
  executePostBounty,
} from "./actions";
import {
  buildCsprTradeTools,
  shouldEnableCsprTradeTools,
} from "./cspr-trade-langchain";
import { buildOperatorExecuteSwapTool } from "./operator-swap-tool";
import { buildOperatorExecuteAddLiquidityTool } from "./operator-lp-tool";
import { buildAgentActionTools } from "./agent-action-tools";
import {
  buildDeltaTools,
  shouldEnableDeltaTools,
} from "./casper-delta/langchain-tools";
import {
  buildGuruTools,
  shouldEnableGuruTools,
} from "./cspr-guru/langchain-tools";
import { isCapabilityEnabled, isSkillPathEnabled } from "./capabilities";
import {
  AUTONOMOUS_NEWS_LIMIT,
  AUTONOMOUS_SKILL_MAX_CHARS,
  getAutonomousCoreToolNames,
  getAutonomousCsprMcpNames,
  getOperatorCoreToolNames,
  getOperatorCsprMcpNames,
  getOperatorMarketplaceToolNames,
  OPERATOR_NEWS_LIMIT,
  OPERATOR_SKILL_MAX_CHARS,
  type CoreToolName,
} from "./tool-tiers";
import {
  compactToolResult,
  stringifyCompactResult,
  type CompactOptions,
} from "./tool-result-compact";

function preview(value: unknown, max = 400): string {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

async function loggedCompact<T>(
  name: string,
  args: Record<string, unknown>,
  logger: ToolCallLogger | undefined,
  fn: () => Promise<T>,
  meta?: Parameters<ToolCallLogger>[3],
  compactOptions?: CompactOptions,
): Promise<string> {
  const result = await fn();
  const compact = compactToolResult(name, result, compactOptions);
  await logger?.(name, args, preview(compact), meta);
  return stringifyCompactResult(compact);
}

export function buildAgentTools(
  ctx: AgentToolContext,
  logger?: ToolCallLogger,
  options?: {
    includeCsprTradeBuildTools?: boolean;
    /** Operator chat — full toolkit + all CSPR.trade tools. */
    operatorChat?: boolean;
    /** Operator chat — portfolio/scan already injected; action-only tools. */
    operatorPreloadDone?: boolean;
    /** Pre-cycle scan already ran — omit scan_opportunities tool. */
    preCycleScanDone?: boolean;
  },
) {
  const domain = ctx.domain.toLowerCase();
  const operatorChat = options?.operatorChat === true;
  const operatorPreloadDone =
    operatorChat && options?.operatorPreloadDone === true;
  const allowed = new Set(
    operatorChat
      ? getOperatorCoreToolNames(ctx.domain, {
          preloadDone: operatorPreloadDone,
        })
      : getAutonomousCoreToolNames(ctx.domain, {
          preCycleScanDone: options?.preCycleScanDone,
        }),
  );

  if (operatorChat && isCapabilityEnabled(ctx.capabilities, "marketplace")) {
    for (const name of getOperatorMarketplaceToolNames(ctx.domain)) {
      allowed.add(name);
    }
  }
  const skillMaxChars = operatorChat
    ? OPERATOR_SKILL_MAX_CHARS
    : AUTONOMOUS_SKILL_MAX_CHARS;
  const newsLimit = operatorChat ? OPERATOR_NEWS_LIMIT : AUTONOMOUS_NEWS_LIMIT;

  function include(name: CoreToolName): boolean {
    return allowed.has(name);
  }

  const core: StructuredToolInterface[] = [];

  if (include("list_marketplace")) {
    core.push(
      tool(
        async ({ filterDomain }) =>
          loggedCompact(
            "list_marketplace",
            { filterDomain },
            logger,
            () => listMarketplace(filterDomain ?? domain),
          ),
        {
          name: "list_marketplace",
          description: "Marketplace capability listings.",
          schema: z.object({
            filterDomain: z
              .string()
              .optional()
              .describe("Optional domain filter"),
          }),
        },
      ),
    );
  }

  if (include("read_skill")) {
    core.push(
      tool(
        async ({ relativePath }) =>
          loggedCompact(
            "read_skill",
            { relativePath },
            logger,
            async () => {
              if (!isSkillPathEnabled(ctx.capabilities, relativePath)) {
                return {
                  error: `Skill "${relativePath}" is disabled — enable it in Agent settings`,
                };
              }
              if (!ctx.session) ctx.session = {};
              const cache = ctx.session.skillCache ?? {};
              if (relativePath in cache) {
                return {
                  path: relativePath,
                  cached: true,
                  note: "Already loaded — use prior content; do not call read_skill again.",
                };
              }
              const result = await readSkill(ctx.skillsPath, relativePath, {
                maxChars: skillMaxChars,
              });
              ctx.session.skillCache = { ...cache, [relativePath]: result };
              return result;
            },
            undefined,
            { skillMaxChars },
          ),
        {
          name: "read_skill",
          description: "Read a skill .md file once per session. Never repeat the same path.",
          schema: z.object({
            relativePath: z
              .string()
              .describe("e.g. casper-trade.md"),
          }),
        },
      ),
    );
  }

  if (include("get_wallet_balance")) {
    core.push(
      tool(
        async () =>
          loggedCompact(
            "get_wallet_balance",
            {},
            logger,
            () => getWalletBalance(ctx.operatingPublicKey),
          ),
        {
          name: "get_wallet_balance",
          description: "Agent operating wallet CSPR balance on testnet.",
          schema: z.object({}),
        },
      ),
    );
  }

  if (include("get_portfolio")) {
    core.push(
      tool(
        async () =>
          loggedCompact(
            "get_portfolio",
            {},
            logger,
            () => fetchAgentPortfolio(ctx.operatingPublicKey),
          ),
        {
          name: "get_portfolio",
          description: "Wallet portfolio — CSPR + CEP-18 token balances.",
          schema: z.object({}),
        },
      ),
    );
  }

  if (include("get_auction_metrics")) {
    core.push(
      tool(
        async () =>
          loggedCompact(
            "get_auction_metrics",
            {},
            logger,
            () => getAuctionMetrics(),
          ),
        {
          name: "get_auction_metrics",
          description: "Testnet auction metrics.",
          schema: z.object({}),
        },
      ),
    );
  }

  if (include("get_validators")) {
    core.push(
      tool(
        async ({ limit }) =>
          loggedCompact("get_validators", { limit }, logger, () =>
            getValidators(limit ?? 3),
          ),
        {
          name: "get_validators",
          description: "Top validators by stake.",
          schema: z.object({
            limit: z.number().optional().describe("Max validators (default 3)"),
          }),
        },
      ),
    );
  }

  if (include("get_indexed_rates_summary")) {
    core.push(
      tool(
        async () =>
          loggedCompact(
            "get_indexed_rates_summary",
            {},
            logger,
            () => getIndexedRatesSummary(),
          ),
        {
          name: "get_indexed_rates_summary",
          description: "Indexed token rates (CSPR.cloud).",
          schema: z.object({}),
        },
      ),
    );
  }

  if (include("scan_opportunities")) {
    core.push(
      tool(
        async () => {
          const opportunities = await runOpportunityScan(ctx);
          const result = {
            count: opportunities.length,
            opportunities: opportunities.slice(0, 5),
          };
          const compact = compactToolResult("scan_opportunities", result);
          await logger?.(
            "scan_opportunities",
            {},
            preview(compact),
            opportunities.length > 0
              ? {
                  eventType: "OPPORTUNITY_FOUND",
                  summary: `Scanned ${opportunities.length} opportunities (top: ${opportunities[0]?.title ?? "none"})`,
                }
              : undefined,
          );
          return stringifyCompactResult(compact);
        },
        {
          name: "scan_opportunities",
          description: "Scan live DeFi/trade opportunities for this domain.",
          schema: z.object({}),
        },
      ),
    );
  }

  if (include("fetch_news")) {
    core.push(
      tool(
        async ({ query, limit }) =>
          loggedCompact("fetch_news", { query, limit }, logger, async () => {
            if (
              !isCapabilityEnabled(ctx.capabilities, "research") &&
              !isCapabilityEnabled(ctx.capabilities, "skill_ecosystem_news")
            ) {
              return {
                error: "News fetch disabled — enable Research or Ecosystem news skill",
              };
            }
            return fetchNews(query, limit ?? newsLimit);
          }),
        {
          name: "fetch_news",
          description: "Casper ecosystem news headlines.",
          schema: z.object({
            query: z.string().optional().describe("Optional keyword filter"),
            limit: z
              .number()
              .optional()
              .describe(`Max articles (default ${newsLimit})`),
          }),
        },
      ),
    );
  }

  if (include("purchase_capability")) {
    core.push(
      tool(
        async ({ listingId, reason }) => {
          const result = await executePurchaseCapability(ctx, listingId, reason);
          const compact = compactToolResult("purchase_capability", result);
          if (result.ok) {
            await logger?.(
              "purchase_capability",
              { listingId, reason },
              preview(compact),
              {
                eventType: "SKILL_ACQUIRED",
                summary: `Purchased ${result.name ?? listingId} via x402`,
                txHash: result.txHash,
              },
            );
          } else {
            await logger?.(
              "purchase_capability",
              { listingId, reason },
              preview(compact),
            );
          }
          return stringifyCompactResult(compact);
        },
        {
          name: "purchase_capability",
          description:
            "Purchase a marketplace capability via x402 (WCSPR). Saves skill to acquired/. Requires facilitator + capabilities-server.",
          schema: z.object({
            listingId: z
              .string()
              .describe("Listing id, e.g. defi-alpha, token-snapshot"),
            reason: z.string().describe("Why this helps the mission"),
          }),
        },
      ),
    );
  }

  if (include("post_bounty")) {
    core.push(
      tool(
        async ({ title, description, priceUsd, reason }) =>
          loggedCompact(
            "post_bounty",
            { title, priceUsd, reason },
            logger,
            () =>
              executePostBounty(ctx, {
                title,
                description,
                priceUsd,
                reason,
              }),
          ),
        {
          name: "post_bounty",
          description: "Post a Rent-a-Human bounty (CREATOR, max $50).",
          schema: z.object({
            title: z.string(),
            description: z.string(),
            priceUsd: z.number().describe("USD price, max 50"),
            reason: z.string(),
          }),
        },
      ),
    );
  }

  const enableCsprTrade =
    operatorChat || shouldEnableCsprTradeTools(ctx);

  if (enableCsprTrade) {
    const mcpNames = operatorChat
      ? getOperatorCsprMcpNames({ preloadDone: operatorPreloadDone })
      : getAutonomousCsprMcpNames(ctx) ?? undefined;

    core.push(
      ...buildCsprTradeTools(ctx, logger, {
        includeBuildTools: options?.includeCsprTradeBuildTools ?? true,
        mcpNames,
        includeSignAndSubmit: !operatorPreloadDone,
      }),
    );

    if (operatorPreloadDone && ctx.signAndSubmit) {
      core.push(buildOperatorExecuteSwapTool(ctx, logger));
      core.push(buildOperatorExecuteAddLiquidityTool(ctx, logger));
    }

    if (!operatorChat && ctx.signAndSubmit) {
      core.push(...buildAgentActionTools(ctx, logger));
    }

    if (!operatorChat && shouldEnableDeltaTools(ctx)) {
      core.push(...buildDeltaTools(ctx, logger));
    }

    if (!operatorChat && shouldEnableGuruTools(ctx)) {
      core.push(...buildGuruTools(ctx, logger));
    }
  }

  return core;
}

/** Dashboard operator chat — pre-load reads, action-only ReAct tools. */
export function buildOperatorChatTools(
  ctx: AgentToolContext,
  logger?: ToolCallLogger,
  options?: { preloadDone?: boolean },
) {
  return buildAgentTools(ctx, logger, {
    operatorChat: true,
    operatorPreloadDone: options?.preloadDone ?? true,
    includeCsprTradeBuildTools: true,
  });
}
