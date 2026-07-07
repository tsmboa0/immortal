import { tool, type StructuredToolInterface } from "@langchain/core/tools";
import { z } from "zod";
import {
  executeAgentSwap,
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

/** One-shot quote → build → approve → sign → submit for operator chat. */
export function buildOperatorExecuteSwapTool(
  ctx: AgentToolContext,
  logger?: ToolCallLogger,
): StructuredToolInterface {
  return tool(
    async ({
      token_in,
      token_out,
      amount,
      slippage_bps,
    }: {
      token_in: string;
      token_out: string;
      amount: string;
      slippage_bps?: number;
    }) => {
      const args = { token_in, token_out, amount, slippage_bps };

      try {
        if (!ctx.signAndSubmit) {
          return stringifyCompactResult({
            ok: false,
            error: "Wallet signing not configured for this session",
          });
        }

        const result = await executeAgentSwap(ctx, args);
        const payload = compactToolResult("operator_execute_swap", result);
        const json = stringifyCompactResult(payload);

        await logger?.(
          "operator_execute_swap",
          args,
          preview(payload),
          result.ok && result.txHash
            ? {
                txHash: result.txHash,
                eventType: "ACTION_EXECUTED",
                summary: result.swap ?? `Swap ${token_in} → ${token_out}`,
              }
            : undefined,
        );

        return json;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const payload = { ok: false, error: message };
        await logger?.("operator_execute_swap", args, preview(payload));
        return stringifyCompactResult(payload);
      }
    },
    {
      name: "operator_execute_swap",
      description:
        "Execute a swap end-to-end (quote, approvals if needed, build, sign, submit). Works for CSPR→token and token→CSPR.",
      schema: z.object({
        token_in: z.string().describe('e.g. "CSPR", "sCSPR", "WUSDT"'),
        token_out: z.string().describe('e.g. "sCSPR", "CSPR"'),
        amount: z.string().describe('Human amount of token_in e.g. "10"'),
        slippage_bps: z
          .number()
          .optional()
          .describe("Slippage tolerance in bps (default 100)"),
      }),
    },
  );
}
