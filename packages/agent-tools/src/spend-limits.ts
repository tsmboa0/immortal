import { fetchAgentPortfolio } from "./portfolio";
import type { AgentToolContext } from "./types";

export const CSPR_MOTES_PER_CSPR = 1_000_000_000;

/** Extra CSPR kept above operating reserve for gas on each action. */
export const GAS_BUFFER_CSPR = 1;

/** Testnet soft caps — limits absurd LLM sizes even when spendCapPerAction is high. */
const SOFT_CAP_BY_MODE: Record<string, number> = {
  AGGRESSIVE: 100,
  MODERATE: 50,
  CONSERVATIVE: 25,
};

export interface SpendClampResult {
  amountCspr: number;
  amountHuman: string;
  clamped: boolean;
  maxAllowedCspr: number;
  nativeBalanceCspr: number;
  reason?: string;
}

function formatCspr(amount: number): string {
  if (amount <= 0) return "0";
  const rounded = Math.round(amount * 10_000) / 10_000;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(4).replace(/\.?0+$/, "");
}

export function parseCsprHuman(value: string | number): number {
  if (typeof value === "number") return value;
  const n = Number(String(value).replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
}

export function motesToCspr(motes: bigint): number {
  return Number(motes) / Number(CSPR_MOTES_PER_CSPR);
}

export function resolveMaxSpendCspr(params: {
  nativeBalanceCspr: number;
  spendCapPerActionMotes: bigint;
  operatingReserveMotes: bigint;
  mode?: string;
}): number {
  const reserve = motesToCspr(params.operatingReserveMotes);
  const cap = motesToCspr(params.spendCapPerActionMotes);
  const modeKey = (params.mode ?? "MODERATE").toUpperCase();
  const softCap = SOFT_CAP_BY_MODE[modeKey] ?? SOFT_CAP_BY_MODE.MODERATE!;

  const available = Math.max(
    0,
    params.nativeBalanceCspr - reserve - GAS_BUFFER_CSPR,
  );

  let max = available;
  if (cap > 0) max = Math.min(max, cap);
  max = Math.min(max, softCap);

  return Math.max(0, Math.round(max * 10_000) / 10_000);
}

export function clampCsprSpend(params: {
  requestedCspr: number;
  nativeBalanceCspr: number;
  spendCapPerActionMotes: bigint;
  operatingReserveMotes: bigint;
  mode?: string;
  /** When true, pick a small default if requested is invalid/zero. */
  defaultIfInvalid?: boolean;
}): SpendClampResult {
  const maxAllowed = resolveMaxSpendCspr(params);
  const nativeBalanceCspr = params.nativeBalanceCspr;
  let amount = params.requestedCspr;
  let clamped = false;
  let reason: string | undefined;

  if (!Number.isFinite(amount) || amount <= 0) {
    if (params.defaultIfInvalid && maxAllowed > 0) {
      amount = Math.min(maxAllowed, modeDefaultCspr(params.mode));
      clamped = true;
      reason = "defaulted_invalid_amount";
    } else {
      return {
        amountCspr: 0,
        amountHuman: "0",
        clamped: true,
        maxAllowedCspr: maxAllowed,
        nativeBalanceCspr,
        reason: "invalid_or_zero_amount",
      };
    }
  } else if (amount > maxAllowed) {
    amount = maxAllowed;
    clamped = true;
    reason = `clamped_to_max_${formatCspr(maxAllowed)}_cspr`;
  }

  amount = Math.round(amount * 10_000) / 10_000;
  if (amount <= 0) {
    return {
      amountCspr: 0,
      amountHuman: "0",
      clamped: true,
      maxAllowedCspr: maxAllowed,
      nativeBalanceCspr,
      reason: "insufficient_balance_after_reserve",
    };
  }

  return {
    amountCspr: amount,
    amountHuman: formatCspr(amount),
    clamped,
    maxAllowedCspr: maxAllowed,
    nativeBalanceCspr,
    reason,
  };
}

function modeDefaultCspr(mode?: string): number {
  const key = (mode ?? "MODERATE").toUpperCase();
  if (key === "AGGRESSIVE") return 1;
  if (key === "CONSERVATIVE") return 0.5;
  return 0.75;
}

export interface TokenSpendClampResult {
  amountHuman: string;
  clamped: boolean;
  maxAllowedHuman: string;
  tokenBalanceHuman: number;
  reason?: string;
}

export interface SwapAmountResolution {
  amountHuman: string;
  tokenIn: string;
  kind: "native" | "token";
  clamped: boolean;
  csprClamp?: SpendClampResult;
  tokenClamp?: TokenSpendClampResult;
}

function formatTokenHuman(amount: number, decimals = 9): string {
  if (amount <= 0) return "0";
  const maxFrac = Math.min(decimals, 8);
  const rounded = Math.round(amount * 10 ** maxFrac) / 10 ** maxFrac;
  return String(rounded).replace(/\.?0+$/, "");
}

export function clampTokenSpend(params: {
  requested: number;
  tokenBalanceHuman: number;
  defaultIfInvalid?: boolean;
  defaultAmount?: number;
}): TokenSpendClampResult {
  const tokenBalanceHuman = params.tokenBalanceHuman;
  let amount = params.requested;
  let clamped = false;
  let reason: string | undefined;

  if (!Number.isFinite(amount) || amount <= 0) {
    if (params.defaultIfInvalid && tokenBalanceHuman > 0) {
      amount = Math.min(
        tokenBalanceHuman,
        params.defaultAmount ?? tokenBalanceHuman,
      );
      clamped = true;
      reason = "defaulted_invalid_amount";
    } else {
      return {
        amountHuman: "0",
        clamped: true,
        maxAllowedHuman: formatTokenHuman(tokenBalanceHuman),
        tokenBalanceHuman,
        reason: "invalid_or_zero_amount",
      };
    }
  }

  if (amount > tokenBalanceHuman) {
    amount = tokenBalanceHuman;
    clamped = true;
    reason = `clamped_to_balance_${formatTokenHuman(amount)}`;
  }

  amount = Math.round(amount * 10 ** 8) / 10 ** 8;
  if (amount <= 0) {
    return {
      amountHuman: "0",
      clamped: true,
      maxAllowedHuman: formatTokenHuman(tokenBalanceHuman),
      tokenBalanceHuman,
      reason: "insufficient_token_balance",
    };
  }

  return {
    amountHuman: formatTokenHuman(amount),
    clamped,
    maxAllowedHuman: formatTokenHuman(tokenBalanceHuman),
    tokenBalanceHuman,
    reason,
  };
}

export async function clampTokenSpendForContext(
  ctx: AgentToolContext,
  tokenSymbol: string,
  requestedHuman: string | number,
  options?: { defaultIfInvalid?: boolean; defaultAmount?: number },
): Promise<TokenSpendClampResult> {
  const portfolio = await fetchAgentPortfolio(ctx.operatingPublicKey);
  const symbol = tokenSymbol.toUpperCase();
  const token = portfolio.tokens.find((t) => t.symbol.toUpperCase() === symbol);

  const balanceHuman = token
    ? parseCsprHuman(token.balanceHuman ?? token.balance ?? "0")
    : 0;

  return clampTokenSpend({
    requested: parseCsprHuman(requestedHuman),
    tokenBalanceHuman: balanceHuman,
    defaultIfInvalid: options?.defaultIfInvalid,
    defaultAmount: options?.defaultAmount,
  });
}

export async function resolveSwapAmountForContext(
  ctx: AgentToolContext,
  tokenIn: string,
  requestedAmount: string,
  options?: { defaultIfInvalid?: boolean },
): Promise<
  | SwapAmountResolution
  | { ok: false; error: string; step: "spend_limit"; clamp?: unknown }
> {
  const symbol = tokenIn.toUpperCase();
  if (symbol === "CSPR") {
    const csprClamp = await clampCsprSpendForContext(
      ctx,
      parseCsprHuman(requestedAmount),
      options,
    );
    if (csprClamp.amountCspr <= 0) {
      return {
        ok: false,
        error: csprClamp.reason ?? "insufficient_balance",
        step: "spend_limit",
        clamp: csprClamp,
      };
    }
    return {
      amountHuman: csprClamp.amountHuman,
      tokenIn,
      kind: "native",
      clamped: csprClamp.clamped,
      csprClamp,
    };
  }

  const tokenClamp = await clampTokenSpendForContext(
    ctx,
    tokenIn,
    requestedAmount,
    options,
  );
  if (parseCsprHuman(tokenClamp.amountHuman) <= 0) {
    return {
      ok: false,
      error: tokenClamp.reason ?? `No ${tokenIn} balance available`,
      step: "spend_limit",
      clamp: tokenClamp,
    };
  }

  return {
    amountHuman: tokenClamp.amountHuman,
    tokenIn,
    kind: "token",
    clamped: tokenClamp.clamped,
    tokenClamp,
  };
}

export async function clampCsprSpendForContext(
  ctx: AgentToolContext,
  requestedCspr: number,
  options?: { defaultIfInvalid?: boolean },
): Promise<SpendClampResult> {
  const portfolio = await fetchAgentPortfolio(ctx.operatingPublicKey);
  const nativeBalanceCspr = parseCsprHuman(
    portfolio.nativeCspr.balanceHuman ?? portfolio.nativeCspr.balance ?? "0",
  );

  return clampCsprSpend({
    requestedCspr,
    nativeBalanceCspr,
    spendCapPerActionMotes: ctx.spendCapPerActionMotes,
    operatingReserveMotes: ctx.operatingReserveMotes,
    mode: ctx.mode,
    defaultIfInvalid: options?.defaultIfInvalid,
  });
}

/** Clamp build_swap / build_add_liquidity args before MCP calls. */
export function clampBuildArgs(
  mcpName: string,
  args: Record<string, unknown>,
  limits: SpendClampResult,
): Record<string, unknown> {
  if (limits.amountCspr <= 0) return args;

  if (mcpName === "build_swap" && typeof args.amount === "string") {
    const requested = parseCsprHuman(args.amount);
    if (requested > limits.amountCspr || requested <= 0) {
      return { ...args, amount: limits.amountHuman };
    }
  }

  if (mcpName === "build_add_liquidity") {
    const next = { ...args };
    if (typeof args.amount_a === "string") {
      const requested = parseCsprHuman(args.amount_a);
      if (requested > limits.amountCspr || requested <= 0) {
        next.amount_a = limits.amountHuman;
      }
    }
    if (typeof args.amount_b === "string") {
      const requested = parseCsprHuman(args.amount_b);
      if (requested > limits.amountCspr || requested <= 0) {
        next.amount_b = limits.amountHuman;
      }
    }
    return next;
  }

  return args;
}
