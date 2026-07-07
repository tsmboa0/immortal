import { tool, type StructuredToolInterface } from "@langchain/core/tools";
import { z } from "zod";
import {
  executeAgentAddLiquidity,
} from "./agent-action-execute";
import {
  compactToolResult,
  stringifyCompactResult,
} from "./tool-result-compact";
import type { AgentToolContext, ToolCallLogger } from "./types";

function preview(value: unknown, max = 400): string {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

/** One-shot add-liquidity for operator chat. */
export function buildOperatorExecuteAddLiquidityTool(
  ctx: AgentToolContext,
  logger?: ToolCallLogger,
): StructuredToolInterface {
  return tool(
    async ({
      token_a,
      token_b,
      amount_a,
      amount_b,
      slippage_bps,
    }: {
      token_a: string;
      token_b: string;
      amount_a?: string;
      amount_b?: string;
      slippage_bps?: number;
    }) => {
      const args = { token_a, token_b, amount_a, amount_b, slippage_bps };

      try {
        if (!ctx.signAndSubmit) {
          return stringifyCompactResult({
            ok: false,
            error: "Wallet signing not configured for this session",
          });
        }

        const result = await executeAgentAddLiquidity(ctx, args);
        const payload = compactToolResult("operator_execute_add_liquidity", result);
        const json = stringifyCompactResult(payload);

        await logger?.(
          "operator_execute_add_liquidity",
          args,
          preview(payload),
          result.ok && result.txHash
            ? {
                txHash: result.txHash,
                eventType: "ACTION_EXECUTED",
                summary: `LP add ${result.pair ?? `${token_a}/${token_b}`}`,
              }
            : undefined,
        );

        return json;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const payload = { ok: false, error: message };
        await logger?.("operator_execute_add_liquidity", args, preview(payload));
        return stringifyCompactResult(payload);
      }
    },
    {
      name: "operator_execute_add_liquidity",
      description:
        "Add liquidity end-to-end (optimal amounts, approvals if needed, build, sign, submit). Use amount_a for CSPR-side sizing or amount_b to size by the other token (e.g. all WUSDT).",
      schema: z.object({
        token_a: z.string().describe('First pool token e.g. "CSPR"'),
        token_b: z.string().describe('Second pool token e.g. "WUSDT"'),
        amount_a: z
          .string()
          .optional()
          .describe("Human amount of token_a (CSPR-side sizing)"),
        amount_b: z
          .string()
          .optional()
          .describe("Human amount of token_b when sizing by the quote token"),
        slippage_bps: z.number().optional(),
      }),
    },
  );
}
