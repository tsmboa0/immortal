import { tool, type StructuredToolInterface } from "@langchain/core/tools";
import { z } from "zod";
import type { AgentToolContext, ToolCallLogger } from "./types";
import { callCsprTradeMcp, listCsprTradeMcpTools } from "./cspr-trade-mcp";
import { extractTxHash, getCasperExplorerTxUrl, extractUnsignedDeployFromMcpResult } from "./casper-tx";
import {
  compactToolResult,
  stringifyCompactResult,
} from "./tool-result-compact";
import {
  clampBuildArgs,
  clampCsprSpendForContext,
  parseCsprHuman,
} from "./spend-limits";

function preview(value: unknown, max = 500): string {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

function compactBuildResult(
  mcpName: string,
  raw: unknown,
  ctx: AgentToolContext,
): unknown {
  const unsignedJson = extractUnsignedDeployFromMcpResult(raw);
  if (!ctx.session) ctx.session = {};
  ctx.session.pendingUnsignedDeployJson = unsignedJson;

  const summary =
    raw && typeof raw === "object" && "summary" in raw
      ? String((raw as { summary: unknown }).summary)
      : `${mcpName.replace(/_/g, " ")} ready`;

  return {
    ok: true,
    ready_to_sign: true,
    deploy_bytes: unsignedJson.length,
    summary,
    next_step:
      "Call cspr_trade_sign_and_submit with use_last_build: true (do not paste deploy JSON into chat).",
  };
}

async function loggedMcp(
  langchainName: string,
  mcpName: string,
  args: Record<string, unknown>,
  ctx: AgentToolContext,
  logger: ToolCallLogger | undefined,
): Promise<string> {
  let callArgs = args;

  if (
    ctx.signAndSubmit &&
    (mcpName === "build_swap" || mcpName === "build_add_liquidity")
  ) {
    const amountField =
      mcpName === "build_swap"
        ? parseCsprHuman(String(args.amount ?? "0"))
        : parseCsprHuman(String(args.amount_a ?? args.amount_b ?? "0"));

    const limits = await clampCsprSpendForContext(ctx, amountField, {
      defaultIfInvalid: mcpName === "build_swap",
    });

    if (limits.amountCspr <= 0) {
      const payload = {
        ok: false,
        error: limits.reason ?? "Amount exceeds wallet balance, reserve, or spend cap",
        maxAllowedCspr: limits.maxAllowedCspr,
        nativeBalanceCspr: limits.nativeBalanceCspr,
      };
      const json = stringifyCompactResult(payload);
      await logger?.(langchainName, { mcp: mcpName, ...args }, preview(payload));
      return json;
    }

    callArgs = clampBuildArgs(mcpName, args, limits);
  }

  const result = await callCsprTradeMcp(mcpName, callArgs, ctx.operatingPublicKey);

  const payload =
    mcpName.startsWith("build_") && ctx.signAndSubmit
      ? compactBuildResult(mcpName, result, ctx)
      : result;

  const compact = compactToolResult(langchainName, payload);
  const json = stringifyCompactResult(compact);
  const txHash = extractTxHash(result);
  await logger?.(
    langchainName,
    { mcp: mcpName, ...args },
    preview(compact),
    txHash
      ? {
          txHash,
          eventType: "ACTION_EXECUTED",
          summary: `On-chain ${mcpName.replace(/_/g, " ")}`,
        }
      : undefined,
  );
  return json;
}

const tradeType = z.enum(["exact_in", "exact_out"]);
const candleInterval = z.enum(["1h", "4h", "1d"]).optional();

type Spec = {
  langchainName: string;
  mcpName: string;
  description: string;
  schema: z.ZodTypeAny;
};

const CSPR_TRADE_SPECS: Spec[] = [
  {
    langchainName: "cspr_trade_get_tokens",
    mcpName: "get_tokens",
    description: "Tradable tokens on CSPR.trade.",
    schema: z.object({
      currency: z.string().optional().describe('Fiat e.g. "USD"'),
    }),
  },
  {
    langchainName: "cspr_trade_get_pairs",
    mcpName: "get_pairs",
    description: "Trading pairs on CSPR.trade.",
    schema: z.object({
      page: z.number().optional(),
      page_size: z.number().optional(),
      order_by: z.enum(["timestamp", "reserve0", "reserve1"]).optional(),
      order_direction: z.enum(["asc", "desc"]).optional(),
      currency: z.string().optional(),
    }),
  },
  {
    langchainName: "cspr_trade_get_pair_details",
    mcpName: "get_pair_details",
    description: "Stats for one pair by package hash.",
    schema: z.object({
      pair: z.string().describe("Pair contract package hash"),
      currency: z.string().optional(),
    }),
  },
  {
    langchainName: "cspr_trade_get_quote",
    mcpName: "get_quote",
    description: "Swap quote — call before build_swap.",
    schema: z.object({
      token_in: z.string(),
      token_out: z.string(),
      amount: z.string().describe('Human amount e.g. "100"'),
      type: tradeType,
    }),
  },
  {
    langchainName: "cspr_trade_get_currencies",
    mcpName: "get_currencies",
    description: "Fiat currencies for price display.",
    schema: z.object({}),
  },
  {
    langchainName: "cspr_trade_get_pair_price_history",
    mcpName: "get_pair_price_history",
    description: "OHLCV candles for a pair.",
    schema: z.object({
      pair: z.string(),
      interval: candleInterval,
      limit: z.number().optional(),
    }),
  },
  {
    langchainName: "cspr_trade_get_token_price_history",
    mcpName: "get_token_price_history",
    description: "OHLCV candles for a token.",
    schema: z.object({
      token: z.string(),
      interval: candleInterval,
      limit: z.number().optional(),
    }),
  },
  {
    langchainName: "cspr_trade_analyze_trade",
    mcpName: "analyze_trade",
    description: "Pre-swap impact, slippage, recommendation.",
    schema: z.object({
      token_in: z.string(),
      token_out: z.string(),
      amount: z.string(),
    }),
  },
  {
    langchainName: "cspr_trade_estimate_price_impact",
    mcpName: "estimate_price_impact",
    description: "Swap price impact %.",
    schema: z.object({
      token_in: z.string(),
      token_out: z.string(),
      amount: z.string(),
    }),
  },
  {
    langchainName: "cspr_trade_estimate_slippage",
    mcpName: "estimate_slippage",
    description: "Expected slippage for a swap.",
    schema: z.object({
      token_in: z.string(),
      token_out: z.string(),
      amount: z.string(),
      slippage_bps: z.number().optional(),
    }),
  },
  {
    langchainName: "cspr_trade_optimal_liquidity_amounts",
    mcpName: "optimal_liquidity_amounts",
    description: "Balanced amounts for add-liquidity.",
    schema: z.object({
      token_a: z.string(),
      token_b: z.string(),
      amount_a: z.string().optional(),
      amount_b: z.string().optional(),
    }),
  },
  {
    langchainName: "cspr_trade_get_native_cspr_balance",
    mcpName: "get_native_cspr_balance",
    description: "Native CSPR balance (defaults to agent wallet).",
    schema: z.object({
      account_public_key: z
        .string()
        .optional()
        .describe("Defaults to agent operating key"),
    }),
  },
  {
    langchainName: "cspr_trade_get_token_balance",
    mcpName: "get_token_balance",
    description: "CEP-18 token balances (defaults to agent wallet).",
    schema: z.object({
      account_public_key: z.string().optional(),
      token: z.string().optional().describe("Token symbol or hash"),
    }),
  },
  {
    langchainName: "cspr_trade_get_liquidity_positions",
    mcpName: "get_liquidity_positions",
    description: "LP positions (defaults to agent wallet).",
    schema: z.object({
      account_public_key: z.string().optional(),
      currency: z.string().optional(),
    }),
  },
  {
    langchainName: "cspr_trade_get_impermanent_loss",
    mcpName: "get_impermanent_loss",
    description: "Impermanent loss for an LP position.",
    schema: z.object({
      account_public_key: z.string().optional(),
      pair: z.string(),
    }),
  },
  {
    langchainName: "cspr_trade_get_portfolio_value",
    mcpName: "get_portfolio_value",
    description: "Total LP portfolio value.",
    schema: z.object({
      account_public_key: z.string().optional(),
      currency: z.string().optional(),
    }),
  },
  {
    langchainName: "cspr_trade_get_position_status",
    mcpName: "get_position_status",
    description: "Token amounts and IL per LP position.",
    schema: z.object({
      account_public_key: z.string().optional(),
      pair_contract_package_hash: z.string().optional(),
    }),
  },
  {
    langchainName: "cspr_trade_get_swap_history",
    mcpName: "get_swap_history",
    description: "Past swaps for wallet or pair.",
    schema: z.object({
      public_key: z.string().optional().describe("Defaults to agent wallet"),
      pair: z.string().optional(),
      page: z.number().optional(),
      page_size: z.number().optional(),
    }),
  },
  {
    langchainName: "cspr_trade_build_swap",
    mcpName: "build_swap",
    description: "Build unsigned swap deploy → then sign_and_submit.",
    schema: z.object({
      token_in: z.string(),
      token_out: z.string(),
      amount: z.string(),
      type: tradeType,
      slippage_bps: z.number().optional(),
      deadline_minutes: z.number().optional(),
      sender_public_key: z.string().optional(),
    }),
  },
  {
    langchainName: "cspr_trade_build_approve_token",
    mcpName: "build_approve_token",
    description: "Build unsigned token approval → then sign_and_submit.",
    schema: z.object({
      token: z.string(),
      amount: z.string().describe("Raw amount in motes"),
      sender_public_key: z.string().optional(),
      spender: z.string().optional(),
    }),
  },
  {
    langchainName: "cspr_trade_build_add_liquidity",
    mcpName: "build_add_liquidity",
    description: "Build unsigned add-liquidity deploy.",
    schema: z.object({
      token_a: z.string(),
      token_b: z.string(),
      amount_a: z.string(),
      amount_b: z.string(),
      slippage_bps: z.number().optional(),
      deadline_minutes: z.number().optional(),
      sender_public_key: z.string().optional(),
    }),
  },
  {
    langchainName: "cspr_trade_build_remove_liquidity",
    mcpName: "build_remove_liquidity",
    description: "Build unsigned remove-liquidity deploy.",
    schema: z.object({
      pair: z.string(),
      percentage: z.number().describe("Percent of LP to remove (1-100)"),
      slippage_bps: z.number().optional(),
      deadline_minutes: z.number().optional(),
      sender_public_key: z.string().optional(),
    }),
  },
];

export function shouldEnableCsprTradeTools(ctx: AgentToolContext): boolean {
  if (ctx.capabilities.trader === false) return false;
  const domain = ctx.domain.toUpperCase();
  return domain === "TRADER" || domain === "DEFI" || ctx.capabilities.trader === true;
}

export function buildCsprTradeTools(
  ctx: AgentToolContext,
  logger?: ToolCallLogger,
  options?: {
    includeBuildTools?: boolean;
    mcpNames?: Set<string>;
    /** When false, omit cspr_trade_sign_and_submit (e.g. operator uses operator_execute_swap). */
    includeSignAndSubmit?: boolean;
  },
) {
  const includeBuild = options?.includeBuildTools ?? true;
  const includeSign = options?.includeSignAndSubmit ?? true;
  const specs = CSPR_TRADE_SPECS.filter((s) => {
    if (options?.mcpNames && !options.mcpNames.has(s.mcpName)) return false;
    return includeBuild || !s.mcpName.startsWith("build_");
  });

  const tools: StructuredToolInterface[] = specs.map((spec) =>
    tool(
      async (args: Record<string, unknown>) =>
        loggedMcp(
          spec.langchainName,
          spec.mcpName,
          args,
          ctx,
          logger,
        ),
      {
        name: spec.langchainName,
        description: spec.description,
        schema: spec.schema,
      },
    ),
  );

  if (!options?.mcpNames) {
    tools.push(
      tool(
        async () => {
          const list = await listCsprTradeMcpTools();
          const payload = {
            endpoint: "CSPR.trade SDK (in-process)",
            network: process.env.CASPER_CHAIN ?? "casper-test",
            tools: list,
            skillHint: "Read casper-trade.md for tool selection rules and safety checks.",
          };
          await logger?.("cspr_trade_list_tools", {}, preview(payload, 400));
          return stringifyCompactResult(payload);
        },
        {
          name: "cspr_trade_list_tools",
          description:
            "List all available CSPR.trade MCP tools and descriptions from the live server.",
          schema: z.object({}),
        },
      ),
    );
  }

  if (ctx.signAndSubmit && includeSign) {
    tools.push(
      tool(
        async (args: {
          unsigned_deploy_json?: string;
          use_last_build?: boolean;
          action_label?: string;
        }) => {
          try {
            const explicit = args.unsigned_deploy_json?.trim();
            const cached = ctx.session?.pendingUnsignedDeployJson;
            const unsignedJson = explicit
              ? extractUnsignedDeployFromMcpResult(explicit)
              : cached ??
                (() => {
                  throw new Error(
                    "No unsigned deploy cached — run build_swap (or build_*) first, then cspr_trade_sign_and_submit with use_last_build: true",
                  );
                })();

            const { txHash, result } = await ctx.signAndSubmit!(unsignedJson);
            if (ctx.session) ctx.session.pendingUnsignedDeployJson = undefined;
            const payload = {
              ok: true,
              txHash,
              explorerUrl: getCasperExplorerTxUrl(txHash),
              action: args.action_label ?? "on-chain transaction",
              result,
            };
            await logger?.(
              "cspr_trade_sign_and_submit",
              {
                action_label: args.action_label ?? "on-chain transaction",
              },
              preview(payload),
              {
                txHash,
                eventType: "ACTION_EXECUTED",
                summary:
                  args.action_label ??
                  `On-chain transaction submitted (${txHash.slice(0, 8)}…)`,
              },
            );
            return stringifyCompactResult(payload);
          } catch (error) {
            const message =
              error instanceof Error ? error.message : String(error);
            const payload = { ok: false, error: message };
            await logger?.(
              "cspr_trade_sign_and_submit",
              { action_label: args.action_label ?? "on-chain transaction" },
              preview(payload),
            );
            return stringifyCompactResult(payload);
          }
        },
        {
          name: "cspr_trade_sign_and_submit",
          description:
            "Sign cached build_* deploy and submit. use_last_build: true after build_swap.",
          schema: z.object({
            use_last_build: z
              .boolean()
              .optional()
              .describe(
                "Default true after build_* — signs the cached unsigned deploy from the last build tool call",
              ),
            unsigned_deploy_json: z
              .string()
              .optional()
              .describe("Only if not using use_last_build"),
            action_label: z
              .string()
              .optional()
              .describe('Human label e.g. "Swap 10 CSPR → sCSPR"'),
          }),
        },
      ),
    );
  }

  return tools;
}

/** Minimal DEX tools for operator chat — keeps Groq TPM low. */
const OPERATOR_CHAT_MCP = new Set([
  "get_quote",
  "build_swap",
  "get_tokens",
  "get_token_balance",
  "get_native_cspr_balance",
]);

export function buildOperatorCsprTradeTools(
  ctx: AgentToolContext,
  logger?: ToolCallLogger,
) {
  return buildCsprTradeTools(ctx, logger, {
    includeBuildTools: true,
    mcpNames: OPERATOR_CHAT_MCP,
  });
}

export { CSPR_TRADE_SPECS };
