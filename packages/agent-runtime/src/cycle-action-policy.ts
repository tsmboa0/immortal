import type { Agent } from "@immortal/db";
import {
  executeAgentAddLiquidity,
  executeAgentSnipe,
  executeAgentSwap,
  shouldEnableCsprTradeTools,
  type AgentToolContext,
  type ToolCallLogger,
} from "@immortal/agent-tools";
import { decryptAgentSecretKey } from "./agent-crypto";
import { signAndSubmitDeploy } from "./casper-sign";
import type { DefiCyclePlan } from "./defi-cycle-policy";

const ACTION_TOOL_NAMES = new Set([
  "purchase_capability",
  "post_bounty",
  "cspr_trade_sign_and_submit",
  "agent_execute_swap",
  "agent_execute_add_liquidity",
  "agent_execute_snipe",
  "agent_execute_delta_open",
  "agent_execute_predict",
  "agent_execute_claim",
  "operator_execute_swap",
  "operator_execute_add_liquidity",
  "deterministic_rebalance",
  "deterministic_add_lp",
  "deterministic_snipe",
]);

export function markActionFromToolResult(
  toolName: string,
  resultPreview: string,
  meta: { eventType?: string; txHash?: string } | undefined,
  state: { actionTaken: boolean },
): void {
  if (state.actionTaken) return;

  const txHash = meta?.txHash;
  const eventType = meta?.eventType;
  if (
    eventType === "ACTION_EXECUTED" ||
    eventType === "SKILL_ACQUIRED" ||
    eventType === "HUMAN_JOB_CREATED" ||
    txHash
  ) {
    state.actionTaken = true;
    return;
  }

  if (!ACTION_TOOL_NAMES.has(toolName)) return;

  try {
    const parsed = JSON.parse(resultPreview) as { ok?: boolean };
    if (parsed.ok === true) state.actionTaken = true;
  } catch {
    if (/\"ok\"\s*:\s*true/.test(resultPreview)) {
      state.actionTaken = true;
    }
  }
}

export function shouldEnforceAction(mode: string): "aggressive" | "moderate" | null {
  const normalized = mode.toUpperCase();
  if (normalized === "AGGRESSIVE") return "aggressive";
  if (normalized === "MODERATE") return "moderate";
  return null;
}

function buildToolContext(agent: Agent): AgentToolContext {
  const caps = (agent.capabilities as Record<string, boolean>) ?? {};
  const secretKeyPem = decryptAgentSecretKey(agent.encryptedSecretKey);

  return {
    agentId: agent.id,
    domain: agent.domain,
    mission: agent.mission,
    operatingPublicKey: agent.operatingPublicKey,
    skillsPath: agent.skillsPath,
    capabilities: caps,
    spendCapPerActionMotes: agent.spendCapPerAction,
    operatingReserveMotes: agent.operatingReserveMotes,
    mode: agent.mode,
    session: {},
    signAndSubmit: async (unsignedDeployJson) =>
      signAndSubmitDeploy({ secretKeyPem, unsignedDeployJson }),
  };
}

/** Last-resort on-chain action — rotates LP / snipe / sCSPR rebalance for DEFI. */
export async function runDeterministicActionFallback(
  agent: Agent,
  toolLogger: ToolCallLogger,
  plan?: DefiCyclePlan | null,
): Promise<boolean> {
  const ctx = buildToolContext(agent);
  if (!shouldEnableCsprTradeTools(ctx)) return false;

  const preferred = plan?.preferredAction ?? "rebalance_scspr";

  try {
    if (preferred === "add_lp" && plan?.lpPair) {
      const result = await executeAgentAddLiquidity(ctx, {
        token_a: plan.lpPair.tokenA,
        token_b: plan.lpPair.tokenB,
      });
      if (result.ok) {
        await toolLogger(
          "deterministic_add_lp",
          { pair: `${plan.lpPair.tokenA}/${plan.lpPair.tokenB}` },
          JSON.stringify(result).slice(0, 400),
          {
            txHash: result.txHash,
            eventType: "ACTION_EXECUTED",
            summary: `Auto LP add ${plan.lpPair.tokenA}/${plan.lpPair.tokenB}`,
          },
        );
        return true;
      }
    }

    if (preferred === "snipe" && plan?.snipeToken) {
      const result = await executeAgentSnipe(ctx, {
        token_out: plan.snipeToken,
      });
      if (result.ok) {
        await toolLogger(
          "deterministic_snipe",
          { token_out: plan.snipeToken },
          JSON.stringify(result).slice(0, 400),
          {
            txHash: result.txHash,
            eventType: "ACTION_EXECUTED",
            summary: `Auto snipe ${plan.snipeToken}`,
          },
        );
        return true;
      }
    }

    const rebalance = await executeAgentSwap(ctx, {
      token_in: "CSPR",
      token_out: "sCSPR",
      amount: agent.mode.toUpperCase() === "AGGRESSIVE" ? "1" : "0.5",
    });

    if (!rebalance.ok) return false;

    await toolLogger(
      "deterministic_rebalance",
      { amount: rebalance.clamp, tokenIn: "CSPR", tokenOut: "sCSPR" },
      JSON.stringify(rebalance).slice(0, 400),
      {
        txHash: rebalance.txHash,
        eventType: "ACTION_EXECUTED",
        summary: rebalance.swap ?? "Auto CSPR → sCSPR rebalance",
      },
    );
    return true;
  } catch {
    return false;
  }
}

/** @deprecated Use runDeterministicActionFallback */
export async function runDeterministicTradeFallback(
  agent: Agent,
  toolLogger: ToolCallLogger,
): Promise<boolean> {
  return runDeterministicActionFallback(agent, toolLogger);
}
