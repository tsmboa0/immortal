import { callCsprTradeMcp } from "./cspr-trade-mcp";
import {
  extractApprovalsFromMcpResult,
  extractTxHash,
  extractUnsignedDeployFromMcpResult,
  getCasperExplorerTxUrl,
} from "./casper-tx";
import { compactToolResult, stringifyCompactResult } from "./tool-result-compact";
import {
  clampCsprSpendForContext,
  clampTokenSpendForContext,
  parseCsprHuman,
  resolveSwapAmountForContext,
  type SwapAmountResolution,
} from "./spend-limits";
import type { AgentToolContext } from "./types";

function mcpError(raw: unknown): string | null {
  if (raw && typeof raw === "object" && "error" in raw) {
    return String((raw as { error: unknown }).error);
  }
  return null;
}

function asRecord(raw: unknown): Record<string, unknown> | null {
  return raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : null;
}

function extractOptimalAmounts(raw: unknown): {
  amountA?: string;
  amountB?: string;
} {
  const root = asRecord(raw);
  if (!root) return {};

  const data = asRecord(root.data) ?? root;
  const amountA =
    data.amount_a ??
    data.amountA ??
    data.token_a_amount ??
    data.tokenAAmount;
  const amountB =
    data.amount_b ??
    data.amountB ??
    data.token_b_amount ??
    data.tokenBAmount;

  return {
    amountA: amountA != null ? String(amountA) : undefined,
    amountB: amountB != null ? String(amountB) : undefined,
  };
}

async function signCachedBuild(
  ctx: AgentToolContext,
  unsignedJson: string,
): Promise<{ txHash: string; result: unknown }> {
  if (!ctx.signAndSubmit) {
    throw new Error("Wallet signing not configured for this session");
  }
  return ctx.signAndSubmit(unsignedJson);
}

async function submitMcpBuildWithApprovals(
  ctx: AgentToolContext,
  buildRaw: unknown,
): Promise<{
  txHash: string;
  result: unknown;
  approvalTxHashes: string[];
}> {
  const approvalTxHashes: string[] = [];
  for (const approvalJson of extractApprovalsFromMcpResult(buildRaw)) {
    const { txHash } = await signCachedBuild(ctx, approvalJson);
    approvalTxHashes.push(txHash);
  }

  const unsignedJson = extractUnsignedDeployFromMcpResult(buildRaw);
  const { txHash, result } = await signCachedBuild(ctx, unsignedJson);
  return { txHash, result, approvalTxHashes };
}

async function submitBuild(
  ctx: AgentToolContext,
  buildRaw: unknown,
): Promise<{ txHash: string; result: unknown; approvalTxHashes: string[] }> {
  return submitMcpBuildWithApprovals(ctx, buildRaw);
}

export interface AgentSwapResult {
  ok: boolean;
  swap?: string;
  quote?: unknown;
  txHash?: string;
  explorerUrl?: string;
  clamp?: unknown;
  error?: string;
  step?: string;
  result?: unknown;
}

export async function executeAgentSwap(
  ctx: AgentToolContext,
  params: {
    token_in: string;
    token_out: string;
    amount: string;
    slippage_bps?: number;
  },
): Promise<AgentSwapResult> {
  const pk = ctx.operatingPublicKey;
  const resolved = await resolveSwapAmountForContext(
    ctx,
    params.token_in,
    params.amount,
    { defaultIfInvalid: true },
  );
  if ("ok" in resolved && resolved.ok === false) {
    return {
      ok: false,
      step: resolved.step,
      error: resolved.error,
      clamp: resolved.clamp,
    };
  }

  const amountResolution = resolved as SwapAmountResolution;
  const amount = amountResolution.amountHuman;
  const clamp =
    amountResolution.csprClamp ?? amountResolution.tokenClamp ?? undefined;

  const quoteRaw = await callCsprTradeMcp(
    "get_quote",
    {
      token_in: params.token_in,
      token_out: params.token_out,
      amount,
      type: "exact_in",
    },
    pk,
  );
  const quoteErr = mcpError(quoteRaw);
  if (quoteErr) {
    return { ok: false, step: "get_quote", error: quoteErr, clamp };
  }

  const impact =
    asRecord(quoteRaw)?.priceImpact ??
    asRecord(quoteRaw)?.price_impact;
  if (impact != null && Number(impact) > 15) {
    return {
      ok: false,
      step: "price_impact",
      error: `Price impact ${Number(impact).toFixed(1)}% exceeds 15% autonomous limit`,
      clamp,
      quote: compactToolResult("cspr_trade_get_quote", quoteRaw),
    };
  }

  const buildArgs: Record<string, unknown> = {
    token_in: params.token_in,
    token_out: params.token_out,
    amount,
    type: "exact_in",
    slippage_bps: params.slippage_bps ?? 100,
    deadline_minutes: 20,
    sender_public_key: pk,
  };
  if (amountResolution.kind === "token" && amountResolution.tokenClamp?.clamped) {
    buildArgs.token_in_balance = amount;
  }

  const buildRaw = await callCsprTradeMcp("build_swap", buildArgs, pk);
  const buildErr = mcpError(buildRaw);
  if (buildErr) {
    return { ok: false, step: "build_swap", error: buildErr, clamp };
  }

  const { txHash, result, approvalTxHashes } = await submitBuild(ctx, buildRaw);

  return {
    ok: true,
    swap: `${amount} ${params.token_in} → ${params.token_out}`,
    quote: compactToolResult("cspr_trade_get_quote", quoteRaw),
    txHash,
    explorerUrl: getCasperExplorerTxUrl(txHash),
    clamp: {
      ...clamp,
      approvalTxHashes: approvalTxHashes.length ? approvalTxHashes : undefined,
    },
    result,
  };
}

export interface AgentLpResult {
  ok: boolean;
  pair?: string;
  amounts?: { amount_a: string; amount_b: string };
  txHash?: string;
  explorerUrl?: string;
  clamp?: unknown;
  error?: string;
  step?: string;
  result?: unknown;
}

export async function executeAgentAddLiquidity(
  ctx: AgentToolContext,
  params: {
    token_a: string;
    token_b: string;
    amount_a?: string;
    amount_b?: string;
    slippage_bps?: number;
  },
): Promise<AgentLpResult> {
  const pk = ctx.operatingPublicKey;
  let clamp: unknown;
  let optimalArgs: Record<string, unknown>;

  if (params.amount_b) {
    const tokenClamp = await clampTokenSpendForContext(
      ctx,
      params.token_b,
      params.amount_b,
      { defaultIfInvalid: true },
    );
    clamp = tokenClamp;
    if (parseCsprHuman(tokenClamp.amountHuman) <= 0) {
      return {
        ok: false,
        step: "spend_limit",
        error: tokenClamp.reason ?? "insufficient_balance",
        clamp,
      };
    }
    optimalArgs = {
      token_a: params.token_a,
      token_b: params.token_b,
      amount_b: tokenClamp.amountHuman,
    };
  } else {
    const csprClamp = await clampCsprSpendForContext(
      ctx,
      parseCsprHuman(params.amount_a ?? "0"),
      { defaultIfInvalid: true },
    );
    clamp = csprClamp;
    if (csprClamp.amountCspr <= 0) {
      return {
        ok: false,
        step: "spend_limit",
        error: csprClamp.reason ?? "insufficient_balance",
        clamp,
      };
    }
    optimalArgs = {
      token_a: params.token_a,
      token_b: params.token_b,
      amount_a: csprClamp.amountHuman,
    };
  }

  const optimalRaw = await callCsprTradeMcp(
    "optimal_liquidity_amounts",
    optimalArgs,
    pk,
  );
  const optimalErr = mcpError(optimalRaw);
  if (optimalErr) {
    return { ok: false, step: "optimal_liquidity_amounts", error: optimalErr, clamp };
  }

  const { amountA, amountB } = extractOptimalAmounts(optimalRaw);
  if (!amountA || !amountB) {
    return {
      ok: false,
      step: "optimal_liquidity_amounts",
      error: "Could not resolve balanced LP amounts",
      clamp,
    };
  }

  const buildRaw = await callCsprTradeMcp(
    "build_add_liquidity",
    {
      token_a: params.token_a,
      token_b: params.token_b,
      amount_a: amountA,
      amount_b: amountB,
      slippage_bps: params.slippage_bps ?? 100,
      deadline_minutes: 20,
      sender_public_key: pk,
    },
    pk,
  );
  const buildErr = mcpError(buildRaw);
  if (buildErr) {
    return { ok: false, step: "build_add_liquidity", error: buildErr, clamp };
  }

  const { txHash, result, approvalTxHashes } = await submitBuild(ctx, buildRaw);

  return {
    ok: true,
    pair: `${params.token_a}/${params.token_b}`,
    amounts: { amount_a: amountA, amount_b: amountB },
    txHash,
    explorerUrl: getCasperExplorerTxUrl(txHash),
    clamp: {
      ...(typeof clamp === "object" && clamp ? clamp : {}),
      approvalTxHashes: approvalTxHashes.length ? approvalTxHashes : undefined,
    },
    result,
  };
}

export async function executeAgentSnipe(
  ctx: AgentToolContext,
  params: {
    token_out: string;
    amount?: string;
    slippage_bps?: number;
  },
): Promise<AgentSwapResult> {
  const mode = ctx.mode?.toUpperCase() ?? "MODERATE";
  const defaultAmount = mode === "AGGRESSIVE" ? "0.5" : "0.25";
  return executeAgentSwap(ctx, {
    token_in: "CSPR",
    token_out: params.token_out,
    amount: params.amount ?? defaultAmount,
    slippage_bps: params.slippage_bps ?? 150,
  });
}

export function formatAgentActionResult(
  toolName: string,
  result: AgentSwapResult | AgentLpResult,
): string {
  return stringifyCompactResult(compactToolResult(toolName, result));
}

export function extractActionTxHash(result: AgentSwapResult | AgentLpResult): string | undefined {
  return result.txHash ?? extractTxHash(result);
}
