import { tool, type StructuredToolInterface } from "@langchain/core/tools";
import { z } from "zod";
import type { AgentToolContext, ToolCallLogger } from "../types";
import { compactToolResult, stringifyCompactResult } from "../tool-result-compact";
import {
  getMarket,
  getMarketPredictions,
  getUserMyMarkets,
  listActiveMarkets,
  quoteParimutuelPayout,
  resolveGuruConfig,
  type GuruMarket,
} from "./config";
import { buildGuruClaimDeploy } from "./deploy";
import { executeAgentClaimPayout, executeAgentPredict } from "./execute";

function preview(value: unknown, max = 400): string {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

function compactMarket(m: GuruMarket & { id?: number }) {
  const marketId = m.marketId ?? m.id ?? 0;
  return {
    id: marketId,
    marketId,
    title: m.title,
    description: m.description?.slice(0, 160),
    predictions: m.predictionCount,
    totalVolumeMotes: m.totalVolume,
    odds: m.odds,
    outcomes: m.outcomeNames,
  };
}

export function shouldEnableGuruTools(ctx: AgentToolContext): boolean {
  const domain = ctx.domain.toUpperCase();
  if (domain === "TRADER" || domain === "DEFI" || domain === "RESEARCH") {
    return true;
  }
  return ctx.capabilities.trader === true;
}

export function buildGuruTools(
  ctx: AgentToolContext,
  logger?: ToolCallLogger,
): StructuredToolInterface[] {
  const pk = ctx.operatingPublicKey;
  const config = resolveGuruConfig();

  const tools: StructuredToolInterface[] = [
    tool(
      async ({ page_size, q }) => {
        const res = await listActiveMarkets({ pageSize: page_size ?? 5, q });
        const payload = {
          count: res.data.length,
          markets: res.data.map(compactMarket),
        };
        const json = stringifyCompactResult(compactToolResult("guru_list_markets", payload));
        await logger?.("guru_list_markets", { page_size, q }, preview(json));
        return json;
      },
      {
        name: "guru_list_markets",
        description: "List active CSPR.guru prediction markets on testnet.",
        schema: z.object({
          page_size: z.number().optional(),
          q: z.string().optional().describe("Search query"),
        }),
      },
    ),
    tool(
      async ({ market_id }) => {
        const market = await getMarket(market_id);
        const json = stringifyCompactResult(
          compactToolResult("guru_get_market", compactMarket(market)),
        );
        await logger?.("guru_get_market", { market_id }, preview(json));
        return json;
      },
      {
        name: "guru_get_market",
        description: "Get one CSPR.guru market by id.",
        schema: z.object({ market_id: z.number() }),
      },
    ),
    tool(
      async ({ market_id, bet_cspr, outcome_index }) => {
        const market = await getMarket(market_id);
        const bet = Number(bet_cspr);
        const payload = {
          marketId: market_id,
          outcomeIndex: outcome_index,
          quote: market.outcomeVolumes
            ? quoteParimutuelPayout({
                betCspr: bet,
                outcomeIndex: outcome_index,
                outcomeVolumesMotes: market.outcomeVolumes,
              })
            : null,
          feeRate: config.feeRate,
          maxAutonomousBetCspr: config.maxBetCspr,
        };
        const json = stringifyCompactResult(compactToolResult("guru_quote_predict", payload));
        await logger?.("guru_quote_predict", { market_id, bet_cspr, outcome_index }, preview(json));
        return json;
      },
      {
        name: "guru_quote_predict",
        description: "Quote parimutuel payout for a CSPR.guru bet (no on-chain tx).",
        schema: z.object({
          market_id: z.number(),
          outcome_index: z.number().describe("0-based outcome index"),
          bet_cspr: z.string(),
        }),
      },
    ),
    tool(
      async () => {
        const payload = await getUserMyMarkets(pk);
        const json = stringifyCompactResult(compactToolResult("guru_get_my_positions", payload));
        await logger?.("guru_get_my_positions", {}, preview(json));
        return json;
      },
      {
        name: "guru_get_my_positions",
        description: "Agent wallet positions on CSPR.guru (active/closed/resolved).",
        schema: z.object({}),
      },
    ),
    tool(
      async ({ market_id, page_size }) => {
        const payload = await getMarketPredictions(market_id, page_size ?? 5);
        const json = stringifyCompactResult(
          compactToolResult("guru_get_market_activity", payload),
        );
        await logger?.("guru_get_market_activity", { market_id }, preview(json));
        return json;
      },
      {
        name: "guru_get_market_activity",
        description: "Recent predictions on a CSPR.guru market.",
        schema: z.object({
          market_id: z.number(),
          page_size: z.number().optional(),
        }),
      },
    ),
    tool(
      async ({ market_id }) => {
        const unsignedJson = buildGuruClaimDeploy({ publicKeyHex: pk, marketId: market_id });
        if (ctx.session) ctx.session.pendingUnsignedDeployJson = unsignedJson;
        const payload = { ok: true, ready_to_sign: true, market_id };
        await logger?.("guru_build_claim", { market_id }, preview(payload));
        return stringifyCompactResult(payload);
      },
      {
        name: "guru_build_claim",
        description: "Build unsigned claim_payout deploy for a resolved market.",
        schema: z.object({ market_id: z.number() }),
      },
    ),
  ];

  if (ctx.signAndSubmit) {
    tools.push(
      tool(
        async ({ market_id, outcome_index, bet_cspr }) => {
          const result = await executeAgentPredict(ctx, {
            market_id,
            outcome_index,
            bet_cspr,
          });
          const json = stringifyCompactResult(
            compactToolResult("agent_execute_predict", result),
          );
          await logger?.(
            "agent_execute_predict",
            { market_id, outcome_index, bet_cspr },
            preview(json),
            result.ok && result.txHash
              ? {
                  txHash: result.txHash,
                  eventType: "ACTION_EXECUTED",
                  summary: `Predict market ${market_id} outcome ${outcome_index}`,
                }
              : undefined,
          );
          return json;
        },
        {
          name: "agent_execute_predict",
          description:
            "One-shot CSPR.guru bet (proxy predict deploy, sign, submit). Bet size clamped (max ~2 CSPR).",
          schema: z.object({
            market_id: z.number(),
            outcome_index: z.number(),
            bet_cspr: z.string().optional(),
          }),
        },
      ),
      tool(
        async ({ market_id }) => {
          const result = await executeAgentClaimPayout(ctx, { market_id });
          const json = stringifyCompactResult(
            compactToolResult("agent_execute_claim", result),
          );
          await logger?.(
            "agent_execute_claim",
            { market_id },
            preview(json),
            result.ok && result.txHash
              ? {
                  txHash: result.txHash,
                  eventType: "ACTION_EXECUTED",
                  summary: `Claim payout market ${market_id}`,
                }
              : undefined,
          );
          return json;
        },
        {
          name: "agent_execute_claim",
          description: "Claim CSPR.guru winnings after market resolution.",
          schema: z.object({ market_id: z.number() }),
        },
      ),
    );
  }

  return tools;
}
