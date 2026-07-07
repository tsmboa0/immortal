import { tool, type StructuredToolInterface } from "@langchain/core/tools";
import { z } from "zod";
import {
  executeAgentAddLiquidity,
  executeAgentSnipe,
  executeAgentSwap,
  formatAgentActionResult,
} from "./agent-action-execute";
import type { AgentToolContext, ToolCallLogger } from "./types";

function preview(value: unknown, max = 400): string {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

export function buildAgentActionTools(
  ctx: AgentToolContext,
  logger?: ToolCallLogger,
): StructuredToolInterface[] {
  if (!ctx.signAndSubmit) return [];

  const domain = ctx.domain.toUpperCase();
  const tools: StructuredToolInterface[] = [];

  tools.push(
    tool(
      async ({ token_in, token_out, amount, slippage_bps }) => {
        const args = { token_in, token_out, amount, slippage_bps };
        const result = await executeAgentSwap(ctx, args);
        const json = formatAgentActionResult("agent_execute_swap", result);
        await logger?.(
          "agent_execute_swap",
          args,
          preview(json),
          result.ok && result.txHash
            ? {
                txHash: result.txHash,
                eventType: "ACTION_EXECUTED",
                summary: result.swap ?? "Swap executed",
              }
            : undefined,
        );
        return json;
      },
      {
        name: "agent_execute_swap",
        description:
          "One-shot swap (quote, build, sign, submit). Amount is clamped to wallet balance, reserve, and spend cap. Prefer over build_swap.",
        schema: z.object({
          token_in: z.string().describe('e.g. "CSPR"'),
          token_out: z.string().describe('e.g. "sCSPR"'),
          amount: z.string().describe('Human amount e.g. "1"'),
          slippage_bps: z.number().optional(),
        }),
      },
    ),
  );

  if (domain === "DEFI" || domain === "TRADER") {
    tools.push(
      tool(
        async ({ token_a, token_b, amount_a, slippage_bps }) => {
          const args = { token_a, token_b, amount_a, slippage_bps };
          const result = await executeAgentAddLiquidity(ctx, args);
          const json = formatAgentActionResult("agent_execute_add_liquidity", result);
          await logger?.(
            "agent_execute_add_liquidity",
            args,
            preview(json),
            result.ok && result.txHash
              ? {
                  txHash: result.txHash,
                  eventType: "ACTION_EXECUTED",
                  summary: `LP add ${result.pair ?? `${token_a}/${token_b}`}`,
                }
              : undefined,
          );
          return json;
        },
        {
          name: "agent_execute_add_liquidity",
          description:
            "One-shot add-liquidity (optimal amounts, build, sign, submit). Use for LP opportunities after sCSPR allocation is adequate.",
          schema: z.object({
            token_a: z.string().describe('First pool token e.g. "CSPR" or "sCSPR"'),
            token_b: z.string().describe('Second pool token e.g. "sCSPR"'),
            amount_a: z
              .string()
              .optional()
              .describe("CSPR-side amount; clamped automatically if omitted"),
            amount_b: z
              .string()
              .optional()
              .describe("Amount of token_b when sizing LP from the quote side"),
            slippage_bps: z.number().optional(),
          }),
        },
      ),
    );

    tools.push(
      tool(
        async ({ token_out, amount, slippage_bps }) => {
          const args = { token_out, amount, slippage_bps };
          const result = await executeAgentSnipe(ctx, args);
          const json = formatAgentActionResult("agent_execute_snipe", result);
          await logger?.(
            "agent_execute_snipe",
            args,
            preview(json),
            result.ok && result.txHash
              ? {
                  txHash: result.txHash,
                  eventType: "ACTION_EXECUTED",
                  summary: result.swap ?? `Snipe ${token_out}`,
                }
              : undefined,
          );
          return json;
        },
        {
          name: "agent_execute_snipe",
          description:
            "Small CSPR → memecoin snipe (quote, build, sign, submit). Use for launch-snipe opportunities; size is capped tightly.",
          schema: z.object({
            token_out: z
              .string()
              .describe('Target token symbol from scan_opportunities / get_tokens'),
            amount: z
              .string()
              .optional()
              .describe('CSPR to spend (default 0.25–0.5, auto-clamped)'),
            slippage_bps: z.number().optional(),
          }),
        },
      ),
    );
  }

  return tools;
}
