import type { Agent } from "@immortal/db";
import {
  callCsprTradeMcp,
  extractUnsignedDeployFromMcpResult,
  getCasperExplorerTxUrl,
} from "@immortal/agent-tools";
import { signAndSubmitDeploy } from "./casper-sign";

export interface SwapIntent {
  amount: string;
  tokenIn: string;
  tokenOut: string;
}

export interface QuoteIntent {
  tokenIn: string;
  tokenOut: string;
  amount: string;
}

function normalizeMessage(text: string): string {
  return text
    .replace(/\bs\s+c\s*spr\b/gi, "sCSPR")
    .replace(/\bscspr\b/gi, "sCSPR")
    .trim();
}

function normalizeToken(symbol: string): string {
  const cleaned = symbol.trim();
  if (/^scspr$/i.test(cleaned) || /^s\s*cspr$/i.test(cleaned)) return "sCSPR";
  if (/^cspr$/i.test(cleaned)) return "CSPR";
  return cleaned;
}

export function parseSwapIntent(message: string): SwapIntent | null {
  const text = normalizeMessage(message);
  const match = text.match(
    /swap\s+(\d+(?:\.\d+)?)\s+(\w+)\s+(?:for|to|into|→)\s+(\w+)/i,
  );
  if (!match) return null;

  return {
    amount: match[1]!,
    tokenIn: normalizeToken(match[2]!),
    tokenOut: normalizeToken(match[3]!),
  };
}

const QUOTE_STOPWORDS = new Set([
  "quote",
  "price",
  "get",
  "give",
  "me",
  "the",
  "a",
  "an",
  "for",
  "of",
  "what",
  "is",
  "my",
  "please",
  "show",
  "fetch",
  "check",
  "want",
  "need",
  "would",
  "could",
  "like",
  "if",
  "when",
  "one",
  "other",
  "each",
]);

function extractTokenPair(
  text: string,
): { tokenIn: string; tokenOut: string } | null {
  for (const match of text.matchAll(/\b(\w+)\s+to\s+(\w+)\b/gi)) {
    if (!QUOTE_STOPWORDS.has(match[1]!.toLowerCase())) {
      return {
        tokenIn: normalizeToken(match[1]!),
        tokenOut: normalizeToken(match[2]!),
      };
    }
  }

  const forMatches = [...text.matchAll(/\b(\w+)\s+for\s+(\w+)\b/gi)];
  for (let i = forMatches.length - 1; i >= 0; i--) {
    const match = forMatches[i]!;
    const left = match[1]!.toLowerCase();
    const right = match[2]!.toLowerCase();
    if (QUOTE_STOPWORDS.has(left) || QUOTE_STOPWORDS.has(right)) continue;
    return {
      tokenIn: normalizeToken(match[1]!),
      tokenOut: normalizeToken(match[2]!),
    };
  }

  return null;
}

function extractQuoteAmount(text: string, tokenIn: string): string {
  const escaped = tokenIn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const beforeToken = new RegExp(`(\\d+(?:\\.\\d+)?)\\s+${escaped}\\b`, "i");
  const match = text.match(beforeToken);
  return match?.[1] ?? "1";
}

export function parseQuoteIntent(message: string): QuoteIntent | null {
  const text = normalizeMessage(message);
  const lower = text.toLowerCase();

  const pair = extractTokenPair(text);
  if (!pair) return null;

  const isQuoteQuestion =
    lower.includes("quote") ||
    lower.includes("price") ||
    /\b(how much|how many|will i get|would i get|receive)\b/.test(lower);

  if (!isQuoteQuestion && !/\b(convert|swap|trade)\b/.test(lower)) {
    return null;
  }

  // Multi-token exploratory conversion — handled by conversion comparison path
  if (
    /\b(one of|cep-18|each|other tokens?)\b/.test(lower) &&
    !/\b(\w+)\s+(to|for)\s+(\w+)\b/.test(lower)
  ) {
    return null;
  }

  return {
    tokenIn: pair.tokenIn,
    tokenOut: pair.tokenOut,
    amount: extractQuoteAmount(text, pair.tokenIn),
  };
}

function formatRawTokenAmount(value: unknown, decimals: number): string {
  const raw = String(value);
  if (!/^\d+$/.test(raw)) return raw;
  const n = Number(raw) / 10 ** decimals;
  return n.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals > 6 ? 4 : Math.min(decimals, 6),
  });
}

function formatPriceImpact(impact: unknown): string {
  const n = Number(impact);
  if (!Number.isFinite(n)) return String(impact);
  return `${n.toFixed(2)}%`;
}

function formatQuoteSummary(
  quote: unknown,
  tokenIn: string,
  tokenOut: string,
  amount: string,
): string {
  if (quote && typeof quote === "object" && "error" in quote) {
    throw new Error(String((quote as { error: unknown }).error));
  }

  const obj =
    quote && typeof quote === "object"
      ? (quote as Record<string, unknown>)
      : {};

  const tokenOutSymbol =
    (typeof obj.tokenOutSymbol === "string" && obj.tokenOutSymbol) || tokenOut;
  const tokenOutDecimals =
    typeof obj.tokenOutDecimals === "number" ? obj.tokenOutDecimals : 9;

  const amountOutFormatted =
    obj.amountOutFormatted ?? obj.amount_out_formatted;
  const amountOutRaw =
    obj.amountOut ??
    obj.amount_out ??
    obj.expectedAmountOut ??
    obj.expected_amount_out;

  const outDisplay =
    typeof amountOutFormatted === "string" && amountOutFormatted.trim()
      ? amountOutFormatted
      : amountOutRaw != null
        ? formatRawTokenAmount(amountOutRaw, tokenOutDecimals)
        : null;

  const impact = obj.priceImpact ?? obj.price_impact ?? obj.priceImpactPercent;
  const pathSymbols = Array.isArray(obj.pathSymbols)
    ? (obj.pathSymbols as string[]).filter(Boolean)
    : null;

  const lines = [
    `Quote: ${amount} ${tokenIn} → ${tokenOutSymbol}`,
    outDisplay != null
      ? `Expected out: ~${outDisplay} ${tokenOutSymbol}`
      : null,
    impact != null ? `Price impact: ${formatPriceImpact(impact)}` : null,
    pathSymbols && pathSymbols.length > 1
      ? `Route: ${pathSymbols.join(" → ")}`
      : null,
  ].filter(Boolean);

  return lines.join("\n");
}

export async function runDirectOperatorQuote(
  agent: Agent,
  intent: QuoteIntent,
): Promise<string> {
  const quote = await callCsprTradeMcp(
    "get_quote",
    {
      token_in: intent.tokenIn,
      token_out: intent.tokenOut,
      amount: intent.amount,
      type: "exact_in",
    },
    agent.operatingPublicKey,
  );

  return formatQuoteSummary(
    quote,
    intent.tokenIn,
    intent.tokenOut,
    intent.amount,
  );
}

export async function runDirectOperatorSwap(
  agent: Agent,
  intent: SwapIntent,
  secretKeyPem: string,
): Promise<string> {
  const pk = agent.operatingPublicKey;

  const quote = await callCsprTradeMcp(
    "get_quote",
    {
      token_in: intent.tokenIn,
      token_out: intent.tokenOut,
      amount: intent.amount,
      type: "exact_in",
    },
    pk,
  );

  if (quote && typeof quote === "object" && "error" in quote) {
    throw new Error(String((quote as { error: unknown }).error));
  }

  const build = await callCsprTradeMcp(
    "build_swap",
    {
      token_in: intent.tokenIn,
      token_out: intent.tokenOut,
      amount: intent.amount,
      type: "exact_in",
      slippage_bps: 100,
      deadline_minutes: 20,
      sender_public_key: pk,
    },
    pk,
  );

  const unsignedJson = extractUnsignedDeployFromMcpResult(build);
  const { txHash } = await signAndSubmitDeploy({
    secretKeyPem,
    unsignedDeployJson: unsignedJson,
  });

  const explorer = getCasperExplorerTxUrl(txHash);
  const quoteSummary = formatQuoteSummary(
    quote,
    intent.tokenIn,
    intent.tokenOut,
    intent.amount,
  );

  return `${quoteSummary}\n\nSwap submitted successfully.\nTx: ${txHash}\n${explorer}`;
}
