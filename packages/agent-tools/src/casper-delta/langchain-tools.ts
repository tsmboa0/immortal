import { tool, type StructuredToolInterface } from "@langchain/core/tools";
import { z } from "zod";
import type { AgentToolContext, ToolCallLogger } from "../types";
import { compactToolResult, stringifyCompactResult } from "../tool-result-compact";
import { executeAgentDeltaOpen } from "./execute";
import {
  buildDeltaDepositLongDeploy,
  buildDeltaDepositShortDeploy,
  buildDeltaWcsprApproveDeploy,
  fetchDeltaPriceHistory,
} from "./deploy";
import { resolveDeltaConfig } from "./config";

function preview(value: unknown, max = 400): string {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

export function shouldEnableDeltaTools(ctx: AgentToolContext): boolean {
  if (ctx.capabilities.trader === false) return false;
  const domain = ctx.domain.toUpperCase();
  return domain === "TRADER" || domain === "DEFI" || ctx.capabilities.trader === true;
}

export function buildDeltaTools(
  ctx: AgentToolContext,
  logger?: ToolCallLogger,
): StructuredToolInterface[] {
  const pk = ctx.operatingPublicKey;
  const config = resolveDeltaConfig();

  const tools: StructuredToolInterface[] = [
    tool(
      async () => {
        const payload = {
          network: "casper-test",
          marketPackageHash: config.marketPackageHash,
          wcsprPackageHash: config.wcsprPackageHash,
          flow:
            "Acquire WCSPR → approve market → deposit_long/deposit_short. Prefer agent_execute_delta_open.",
          priceHistory: await fetchDeltaPriceHistory(12),
        };
        const json = stringifyCompactResult(compactToolResult("delta_get_context", payload));
        await logger?.("delta_get_context", {}, preview(json));
        return json;
      },
      {
        name: "delta_get_context",
        description: "Casper Delta perps context — contracts, WCSPR flow, price history.",
        schema: z.object({}),
      },
    ),
    tool(
      async ({ amount_wcspr }) => {
        const unsignedJson = buildDeltaWcsprApproveDeploy({
          publicKeyHex: pk,
          amountWcspr: amount_wcspr,
        });
        if (ctx.session) ctx.session.pendingUnsignedDeployJson = unsignedJson;
        const payload = { ok: true, ready_to_sign: true, step: "approve", summary: `Approve ${amount_wcspr} WCSPR for Delta market` };
        await logger?.("delta_build_approve", { amount_wcspr }, preview(payload));
        return stringifyCompactResult(payload);
      },
      {
        name: "delta_build_approve",
        description: "Build unsigned WCSPR approve for Casper Delta market.",
        schema: z.object({
          amount_wcspr: z.string().describe("WCSPR amount e.g. 1"),
        }),
      },
    ),
    tool(
      async ({ amount_wcspr }) => {
        const unsignedJson = buildDeltaDepositLongDeploy({ publicKeyHex: pk, amountWcspr: amount_wcspr });
        if (ctx.session) ctx.session.pendingUnsignedDeployJson = unsignedJson;
        const payload = { ok: true, ready_to_sign: true, side: "long", amount_wcspr };
        await logger?.("delta_build_deposit_long", { amount_wcspr }, preview(payload));
        return stringifyCompactResult(payload);
      },
      {
        name: "delta_build_deposit_long",
        description: "Build unsigned deposit_long (open long WCSPR perp). Approve first.",
        schema: z.object({ amount_wcspr: z.string() }),
      },
    ),
    tool(
      async ({ amount_wcspr }) => {
        const unsignedJson = buildDeltaDepositShortDeploy({ publicKeyHex: pk, amountWcspr: amount_wcspr });
        if (ctx.session) ctx.session.pendingUnsignedDeployJson = unsignedJson;
        const payload = { ok: true, ready_to_sign: true, side: "short", amount_wcspr };
        await logger?.("delta_build_deposit_short", { amount_wcspr }, preview(payload));
        return stringifyCompactResult(payload);
      },
      {
        name: "delta_build_deposit_short",
        description: "Build unsigned deposit_short (open short WCSPR perp). Approve first.",
        schema: z.object({ amount_wcspr: z.string() }),
      },
    ),
  ];

  if (ctx.signAndSubmit) {
    tools.push(
      tool(
        async ({ side, amount_wcspr }) => {
          const result = await executeAgentDeltaOpen(ctx, { side, amount_wcspr });
          const json = stringifyCompactResult(compactToolResult("agent_execute_delta_open", result));
          await logger?.(
            "agent_execute_delta_open",
            { side, amount_wcspr },
            preview(json),
            result.ok && result.txHash
              ? {
                  txHash: result.txHash,
                  eventType: "ACTION_EXECUTED",
                  summary: `Delta ${side} ${result.amountWcspr ?? ""} WCSPR`,
                }
              : undefined,
          );
          return json;
        },
        {
          name: "agent_execute_delta_open",
          description:
            "One-shot Casper Delta perp open (WCSPR acquire, approve, deposit). side=long|short. Size clamped.",
          schema: z.object({
            side: z.enum(["long", "short"]),
            amount_wcspr: z.string().optional().describe("WCSPR size; auto-clamped"),
          }),
        },
      ),
    );
  }

  return tools;
}
