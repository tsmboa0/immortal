import { callCsprTradeMcp } from "./cspr-trade-mcp";
import { getWalletBalance, normalizeCasperPublicKey } from "./casper-data";

export interface PortfolioToken {
  symbol: string;
  name?: string;
  balance: string;
  balanceHuman?: string;
  valueUsd?: number;
  contractHash?: string;
  decimals?: number;
}

export interface AgentPortfolio {
  nativeCspr: PortfolioToken;
  tokens: PortfolioToken[];
  totalValueUsd?: number;
}

export interface WithdrawableAsset {
  symbol: string;
  name?: string;
  balanceHuman: string;
  balanceRaw: string;
  decimals: number;
  contractPackageHash?: string;
  kind: "native" | "token";
}

function parseDisplayAmount(value: string): number {
  return Number(value.replace(/,/g, "")) || 0;
}

export function countPortfolioAssets(portfolio: AgentPortfolio): number {
  let count = 0;
  const native =
    portfolio.nativeCspr.balanceHuman ?? portfolio.nativeCspr.balance ?? "0";
  if (parseDisplayAmount(native) > 0) count += 1;
  count += portfolio.tokens.length;
  return count;
}

export function buildWithdrawableAssets(
  portfolio: AgentPortfolio,
): WithdrawableAsset[] {
  const assets: WithdrawableAsset[] = [];
  const nativeHuman =
    portfolio.nativeCspr.balanceHuman ?? portfolio.nativeCspr.balance ?? "0";

  if (parseDisplayAmount(nativeHuman) > 0) {
    assets.push({
      symbol: "CSPR",
      name: portfolio.nativeCspr.name ?? "Casper",
      balanceHuman: nativeHuman,
      balanceRaw: portfolio.nativeCspr.balance,
      decimals: portfolio.nativeCspr.decimals ?? 9,
      kind: "native",
    });
  }

  for (const token of portfolio.tokens) {
    assets.push({
      symbol: token.symbol,
      name: token.name,
      balanceHuman: token.balanceHuman ?? token.balance,
      balanceRaw: token.balance,
      decimals: token.decimals ?? DEFAULT_TOKEN_DECIMALS,
      contractPackageHash: token.contractHash,
      kind: "token",
    });
  }

  return assets;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function pickString(obj: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const v = obj[key];
    if (typeof v === "string" && v.trim()) return v;
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
  }
  return undefined;
}

function pickNumber(obj: Record<string, unknown>, ...keys: string[]): number | undefined {
  for (const key of keys) {
    const v = obj[key];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() && !Number.isNaN(Number(v))) {
      return Number(v);
    }
  }
  return undefined;
}

const DEFAULT_TOKEN_DECIMALS = 9;

function formatRawTokenBalance(raw: string, decimals?: number): string | undefined {
  if (!/^\d+$/.test(raw)) return undefined;
  const dec = decimals ?? DEFAULT_TOKEN_DECIMALS;
  if (dec <= 0) return raw;

  const value = Number(raw) / 10 ** dec;
  if (!Number.isFinite(value)) return undefined;

  return value.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: dec > 6 ? 4 : Math.min(dec, 6),
  });
}

function normalizeTokenEntry(raw: unknown): PortfolioToken | null {
  const obj = asRecord(raw);
  if (!obj) return null;

  const symbol =
    pickString(obj, "symbol", "token", "ticker", "name") ?? "UNKNOWN";
  const balanceRaw =
    pickString(obj, "balance", "amount", "balance_motes", "balanceMotes") ??
    "0";
  const decimals = pickNumber(obj, "decimals");
  const balanceHuman =
    pickString(
      obj,
      "balanceFormatted",
      "balance_formatted",
      "balance_human",
      "balanceHuman",
    ) ?? formatRawTokenBalance(balanceRaw, decimals);

  if (balanceRaw === "0" || balanceRaw === "0.0") return null;

  return {
    symbol,
    name: pickString(obj, "name", "token_name"),
    balance: balanceRaw,
    balanceHuman: balanceHuman ?? balanceRaw,
    valueUsd: pickNumber(obj, "value_usd", "valueUsd", "usd_value", "fiat_value"),
    contractHash: pickString(
      obj,
      "contractPackageHash",
      "contract_package_hash",
      "contract_hash",
      "contractHash",
      "hash",
    ),
    decimals,
  };
}

function collectTokenRows(value: unknown): PortfolioToken[] {
  if (Array.isArray(value)) {
    return value
      .map(normalizeTokenEntry)
      .filter((t): t is PortfolioToken => t != null);
  }

  const obj = asRecord(value);
  if (!obj) return [];

  const listKeys = ["tokens", "balances", "items", "data", "results"];
  for (const key of listKeys) {
    if (Array.isArray(obj[key])) {
      return collectTokenRows(obj[key]);
    }
  }

  const single = normalizeTokenEntry(obj);
  return single ? [single] : [];
}

function normalizeNative(value: unknown): PortfolioToken | null {
  const obj = asRecord(value);
  if (!obj) return null;

  if (typeof obj.error === "string" || typeof obj.text === "string") {
    const msg = String(obj.error ?? obj.text);
    if (/error|invalid|not found/i.test(msg)) return null;
  }

  const balance =
    pickString(
      obj,
      "balance",
      "balance_human",
      "balanceHuman",
      "balance_cspr",
      "balanceCspr",
      "amount",
      "native_balance",
    ) ?? undefined;

  if (!balance) return null;

  return {
    symbol: "CSPR",
    name: "Casper",
    balance,
    balanceHuman: pickString(obj, "balance_human", "balanceHuman") ?? balance,
    valueUsd: pickNumber(obj, "value_usd", "valueUsd", "usd_value"),
  };
}

async function fetchNativeCspr(
  operatingPublicKey: string,
): Promise<PortfolioToken> {
  const normalized = normalizeCasperPublicKey(operatingPublicKey);

  const wallet = await getWalletBalance(normalized);
  if (!wallet.error && wallet.balanceCspr != null) {
    const cspr = wallet.balanceCspr.toLocaleString("en-US", {
      maximumFractionDigits: 4,
    });
    return {
      symbol: "CSPR",
      name: "Casper",
      balance: cspr,
      balanceHuman: cspr,
    };
  }

  const mcpRaw = await callCsprTradeMcp(
    "get_native_cspr_balance",
    {},
    normalized,
  );
  const fromMcp = normalizeNative(mcpRaw);
  if (fromMcp) return fromMcp;

  return {
    symbol: "CSPR",
    name: "Casper",
    balance: "0",
    balanceHuman: "0",
  };
}

export async function fetchAgentPortfolio(
  operatingPublicKey: string,
): Promise<AgentPortfolio> {
  const normalized = normalizeCasperPublicKey(operatingPublicKey);

  const [nativeCspr, tokenRaw, portfolioRaw] = await Promise.all([
    fetchNativeCspr(normalized),
    callCsprTradeMcp("get_token_balance", {}, normalized),
    callCsprTradeMcp(
      "get_portfolio_value",
      { currency: "USD" },
      normalized,
    ).catch(() => null),
  ]);
  const tokenRows = collectTokenRows(tokenRaw);

  const portfolioObj = asRecord(portfolioRaw);
  const totalValueUsd = portfolioObj
    ? pickNumber(portfolioObj, "total_value_usd", "totalValueUsd", "value", "total")
    : undefined;

  const seen = new Set<string>();
  const tokens = tokenRows.filter((t) => {
    const key = t.symbol.toUpperCase();
    if (key === "CSPR" || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return { nativeCspr, tokens, totalValueUsd };
}
