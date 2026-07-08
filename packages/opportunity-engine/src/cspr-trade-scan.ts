import { CsprTradeClient } from "@make-software/cspr-trade-mcp-sdk";

export type CsprTradeNetwork = "mainnet" | "testnet";

export function resolveCsprTradeNetwork(): CsprTradeNetwork {
  const chain = process.env.CASPER_CHAIN ?? "casper-test";
  return chain === "casper" ? "mainnet" : "testnet";
}

let client: CsprTradeClient | null = null;

function getClient(): CsprTradeClient {
  if (!client) {
    client = new CsprTradeClient({ network: resolveCsprTradeNetwork() });
  }
  return client;
}

export interface PairSummary {
  pairHash: string;
  token0: string;
  token1: string;
  reserve0: string;
  reserve1: string;
}

export async function fetchPairSummaries(limit = 12): Promise<PairSummary[]> {
  try {
    const raw = await getClient().getPairs({
      page: 1,
      pageSize: limit,
      orderBy: "timestamp",
      orderDirection: "desc",
    });

    const rows =
      raw && typeof raw === "object" && "data" in raw
        ? (raw as { data: unknown }).data
        : raw;

    if (!Array.isArray(rows)) return [];

    return rows.slice(0, limit).map((p) => {
      const row = p as unknown as Record<string, unknown>;
      const t0 = row.token0 as unknown as Record<string, unknown> | undefined;
      const t1 = row.token1 as unknown as Record<string, unknown> | undefined;
      return {
        pairHash: String(row.contractPackageHash ?? row.contract_package_hash ?? ""),
        token0: String(t0?.symbol ?? "?"),
        token1: String(t1?.symbol ?? "?"),
        reserve0: String(row.reserve0 ?? "0"),
        reserve1: String(row.reserve1 ?? "0"),
      };
    });
  } catch {
    return [];
  }
}

export interface TokenSummary {
  symbol: string;
  name: string;
  id: string;
}

const CORE_SYMBOLS = new Set([
  "CSPR",
  "WCSPR",
  "sCSPR",
  "WUSDT",
  "WETH",
  "USDT",
]);

export async function fetchNonCoreTokens(): Promise<TokenSummary[]> {
  try {
    const raw = await getClient().getTokens();
    const list = Array.isArray(raw) ? raw : [];
    return list
      .map((t) => {
        const row = t as unknown as Record<string, unknown>;
        return {
          symbol: String(row.symbol ?? ""),
          name: String(row.name ?? ""),
          id: String(row.id ?? row.packageHash ?? ""),
        };
      })
      .filter((t) => t.symbol && !CORE_SYMBOLS.has(t.symbol.toUpperCase()));
  } catch {
    return [];
  }
}

export interface ScsprQuoteSummary {
  amountIn: string;
  amountOut: string;
  amountInFormatted?: string;
  amountOutFormatted?: string;
  priceImpact?: number;
}

function parseQuoteFields(quote: Record<string, unknown>, fallbackIn: string): ScsprQuoteSummary {
  const impactRaw = quote.price_impact ?? quote.priceImpact;
  let priceImpact: number | undefined;
  if (typeof impactRaw === "number") priceImpact = impactRaw;
  else if (typeof impactRaw === "string" && impactRaw.trim()) {
    priceImpact = Number(impactRaw);
  }

  return {
    amountIn: String(quote.amount_in ?? quote.amountIn ?? fallbackIn),
    amountOut: String(quote.amount_out ?? quote.amountOut ?? ""),
    amountInFormatted:
      typeof quote.amount_in_formatted === "string"
        ? quote.amount_in_formatted
        : typeof quote.amountInFormatted === "string"
          ? quote.amountInFormatted
          : undefined,
    amountOutFormatted:
      typeof quote.amount_out_formatted === "string"
        ? quote.amount_out_formatted
        : typeof quote.amountOutFormatted === "string"
          ? quote.amountOutFormatted
          : undefined,
    priceImpact: Number.isFinite(priceImpact) ? priceImpact : undefined,
  };
}

export async function fetchScsprSwapQuote(
  amountCspr = "1",
): Promise<ScsprQuoteSummary | null> {
  try {
    const quote = await getClient().getQuote({
      tokenIn: "CSPR",
      tokenOut: "sCSPR",
      amount: amountCspr,
      type: "exact_in",
    });
    if (!quote || typeof quote !== "object") return null;
    return parseQuoteFields(quote as unknown as Record<string, unknown>, amountCspr);
  } catch {
    return null;
  }
}

export async function fetchScsprReverseQuote(
  amountScspr = "1",
): Promise<ScsprQuoteSummary | null> {
  try {
    const quote = await getClient().getQuote({
      tokenIn: "sCSPR",
      tokenOut: "CSPR",
      amount: amountScspr,
      type: "exact_in",
    });
    if (!quote || typeof quote !== "object") return null;
    return parseQuoteFields(quote as unknown as Record<string, unknown>, amountScspr);
  } catch {
    return null;
  }
}
