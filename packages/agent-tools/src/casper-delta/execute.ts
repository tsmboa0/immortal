import { callCsprTradeMcp } from "../cspr-trade-mcp";
import { getCasperExplorerTxUrl } from "../casper-tx";
import type { AgentToolContext } from "../types";
import { clampCsprSpendForContext, parseCsprHuman } from "../spend-limits";
import {
  buildDeltaDepositLongDeploy,
  buildDeltaDepositShortDeploy,
  buildDeltaWcsprApproveDeploy,
  buildDeltaWcsprWrapDeploy,
} from "./deploy";
import { resolveDeltaConfig } from "./config";

function parseBalanceHuman(raw: unknown): number {
  if (raw == null) return 0;
  return parseCsprHuman(String(raw));
}

async function fetchWcsprBalance(ctx: AgentToolContext): Promise<number> {
  const raw = await callCsprTradeMcp(
    "get_token_balance",
    { token: "WCSPR" },
    ctx.operatingPublicKey,
  );
  if (Array.isArray(raw)) {
    const row = raw.find(
      (t) =>
        String((t as { symbol?: string }).symbol ?? "").toUpperCase() ===
        "WCSPR",
    ) as { balance?: string; balanceHuman?: string } | undefined;
    return parseBalanceHuman(row?.balanceHuman ?? row?.balance);
  }
  if (raw && typeof raw === "object" && "tokens" in raw) {
    const tokens = (raw as { tokens: Array<{ symbol: string; balanceHuman?: string; balance?: string }> })
      .tokens;
    const row = tokens.find((t) => t.symbol.toUpperCase() === "WCSPR");
    return parseBalanceHuman(row?.balanceHuman ?? row?.balance);
  }
  return 0;
}

async function submitDeploy(
  ctx: AgentToolContext,
  unsignedJson: string,
): Promise<{ txHash: string; result: unknown }> {
  if (!ctx.signAndSubmit) {
    throw new Error("Wallet signing not configured");
  }
  return ctx.signAndSubmit(unsignedJson);
}

async function ensureWcsprBalance(
  ctx: AgentToolContext,
  neededWcspr: number,
): Promise<{ ok: boolean; error?: string; steps?: string[] }> {
  const balance = await fetchWcsprBalance(ctx);
  if (balance >= neededWcspr) {
    return { ok: true, steps: [`WCSPR balance ${balance.toFixed(4)} sufficient`] };
  }

  const deficit = Math.max(neededWcspr - balance, 0.1);
  const wrapAmount = Math.ceil(deficit * 100) / 100;
  const steps: string[] = [`WCSPR low (${balance.toFixed(4)}), wrapping ${wrapAmount} CSPR`];

  try {
    const wrapJson = buildDeltaWcsprWrapDeploy({
      publicKeyHex: ctx.operatingPublicKey,
      amountCspr: String(wrapAmount),
    });
    await submitDeploy(ctx, wrapJson);
    steps.push(`Wrapped ${wrapAmount} CSPR → WCSPR`);
    return { ok: true, steps };
  } catch (wrapError) {
    return {
      ok: false,
      error:
        wrapError instanceof Error
          ? wrapError.message
          : "Could not acquire WCSPR — swap CSPR→WCSPR on CSPR.trade or use delta faucet",
      steps,
    };
  }
}

export interface DeltaPositionResult {
  ok: boolean;
  side?: "long" | "short";
  amountWcspr?: string;
  txHash?: string;
  explorerUrl?: string;
  steps?: string[];
  clamp?: unknown;
  error?: string;
  step?: string;
}

export async function executeAgentDeltaOpen(
  ctx: AgentToolContext,
  params: {
    side: "long" | "short";
    amount_wcspr?: string;
  },
): Promise<DeltaPositionResult> {
  const config = resolveDeltaConfig();
  const requested = parseCsprHuman(params.amount_wcspr ?? "0");
  const clamp = await clampCsprSpendForContext(ctx, requested, {
    defaultIfInvalid: true,
  });

  if (clamp.amountCspr <= 0) {
    return {
      ok: false,
      step: "spend_limit",
      error: clamp.reason ?? "insufficient_balance",
      clamp,
    };
  }

  const amountWcspr = clamp.amountHuman;
  const steps: string[] = [];

  const wcsprReady = await ensureWcsprBalance(ctx, clamp.amountCspr);
  if (!wcsprReady.ok) {
    return {
      ok: false,
      step: "wcspr",
      error: wcsprReady.error,
      steps: wcsprReady.steps,
      clamp,
    };
  }
  if (wcsprReady.steps) steps.push(...wcsprReady.steps);

  try {
    const approveJson = buildDeltaWcsprApproveDeploy({
      publicKeyHex: ctx.operatingPublicKey,
      amountWcspr,
    });
    const approve = await submitDeploy(ctx, approveJson);
    steps.push(`Approved market for ${amountWcspr} WCSPR (tx ${approve.txHash.slice(0, 8)}…)`);
  } catch (error) {
    return {
      ok: false,
      step: "approve",
      error: error instanceof Error ? error.message : String(error),
      steps,
      clamp,
    };
  }

  const depositJson =
    params.side === "long"
      ? buildDeltaDepositLongDeploy({
          publicKeyHex: ctx.operatingPublicKey,
          amountWcspr,
        })
      : buildDeltaDepositShortDeploy({
          publicKeyHex: ctx.operatingPublicKey,
          amountWcspr,
        });

  try {
    const deposit = await submitDeploy(ctx, depositJson);
    steps.push(
      `Opened ${params.side} with ${amountWcspr} WCSPR (market ${config.marketPackageHash.slice(0, 8)}…)`,
    );
    return {
      ok: true,
      side: params.side,
      amountWcspr,
      txHash: deposit.txHash,
      explorerUrl: getCasperExplorerTxUrl(deposit.txHash),
      steps,
      clamp,
    };
  } catch (error) {
    return {
      ok: false,
      step: params.side === "long" ? "deposit_long" : "deposit_short",
      error: error instanceof Error ? error.message : String(error),
      steps,
      clamp,
    };
  }
}
