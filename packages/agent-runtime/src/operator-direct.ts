import type { Agent } from "@immortal/db";
import {
  callCsprTradeMcp,
  fetchAgentPortfolio,
  type AgentPortfolio,
} from "@immortal/agent-tools";
import {
  formatOpportunitiesForPrompt,
  scanOpportunities,
  type Opportunity,
} from "@immortal/opportunity-engine";

function normalizeMessage(text: string): string {
  return text.replace(/\bs\s+c\s*spr\b/gi, "sCSPR").replace(/\bscspr\b/gi, "sCSPR").trim();
}

const TOKEN_ALIASES: Record<string, string> = {
  cspr: "CSPR",
  scspr: "sCSPR",
  wusdt: "WUSDT",
  usdt: "WUSDT",
};

function normalizeTokenSymbol(raw: string): string {
  const key = raw.trim().toLowerCase();
  return TOKEN_ALIASES[key] ?? raw.trim().toUpperCase();
}

function isTradeQuoteOrAnalysisQuestion(lower: string): boolean {
  return (
    /\b(convert|swap|trade|exchange|quote|price)\b/.test(lower) ||
    /\b(how much|how many|what amount|will i get|would i get|receive)\b/.test(
      lower,
    ) ||
    /\b(action|advise|recommend|opportunit(y|ies)|should i)\b/.test(lower)
  );
}

/** e.g. "what is my sCSPR balance?" — strict single-token lookup */
export function parseTokenBalanceIntent(message: string): string | null {
  const text = normalizeMessage(message);
  const lower = text.toLowerCase();
  if (isTradeQuoteOrAnalysisQuestion(lower)) return null;
  if (!/\bbalance\b/.test(lower)) return null;

  const match =
    text.match(/\bmy\s+([A-Za-z0-9]{2,12})\s+balance\b/i) ??
    text.match(/\bbalance\s+of\s+(?:my\s+)?([A-Za-z0-9]{2,12})\b/i);

  if (!match) return null;
  const token = normalizeTokenSymbol(match[1]!);
  if (token === "PORTFOLIO") return null;
  return token;
}

/** Strict holdings lookup — not swap/quote/analysis questions */
export function parsePortfolioIntent(message: string): boolean {
  const lower = normalizeMessage(message).toLowerCase();
  if (parseTokenBalanceIntent(message)) return false;
  if (isTradeQuoteOrAnalysisQuestion(lower)) return false;

  return (
    /\b(show|check|view)\s+my\s+portfolio\b/.test(lower) ||
    /\bwhat('s| is| does)\s+my\s+portfolio\b/.test(lower) ||
    /\bportfolio look(s)? like\b/.test(lower) ||
    /\bwhat tokens do i hold\b/.test(lower) ||
    /\bwhat tokens do i have\b/.test(lower) ||
    /\bwhat (tokens|assets) (do i|i) hold\b/.test(lower) ||
    /\bwhat (tokens|assets) (do i|i) have\b/.test(lower) ||
    /\blist my (tokens|holdings|balances)\b/.test(lower) ||
    (/\bholdings?\b/.test(lower) &&
      /\b(what|show|list|my)\b/.test(lower) &&
      !/\bconvert\b/.test(lower))
  );
}

/** "If I convert CSPR to CEP-18, how much do I get?" — real multi-quote, not portfolio dump */
export function parseConversionComparisonIntent(message: string): boolean {
  const lower = normalizeMessage(message).toLowerCase();
  if (parsePortfolioIntent(message)) return false;

  const wantsOutput =
    /\b(how much|how many|what amount|will i get|would i get|receive)\b/.test(
      lower,
    );
  const mentionsCspr = /\bcspr\b/.test(lower);
  const mentionsToken =
    /\b(cep-18|token|scspr|wusdt)\b/.test(lower) ||
    (mentionsCspr && /\b(one of|other|another)\b/.test(lower));
  const wantsConvert =
    /\b(convert|conversion|swap|trade|exchange)\b/.test(lower) ||
    (mentionsCspr && mentionsToken && wantsOutput);

  return wantsConvert && wantsOutput;
}

function extractConversionAmount(message: string): number {
  const text = normalizeMessage(message);
  const match = text.match(/\b(\d+(?:\.\d+)?)\s+cspr\b/i);
  if (match) return Math.max(Number(match[1]), 0.01);
  return 1;
}

export async function runDirectConversionComparison(
  agent: Agent,
  message: string,
): Promise<string> {
  const amount = extractConversionAmount(message);
  const portfolio = await fetchAgentPortfolio(agent.operatingPublicKey);

  const targets = portfolio.tokens.filter(
    (t) => t.symbol.toUpperCase() !== "CSPR",
  );

  const tokenSymbols =
    targets.length > 0
      ? targets.map((t) => t.symbol)
      : ["sCSPR", "WUSDT"];

  const lines = [
    `Live **CSPR → CEP-18** quotes on CSPR.trade (**${amount} CSPR** exact in):`,
    "",
  ];

  for (const symbol of tokenSymbols) {
    const quote = await fetchSwapQuotePreview(agent, amount, "CSPR", symbol);
    if (quote) {
      lines.push(`- ${quote.replace(/^Quote:\s*/, "")}`);
    } else {
      lines.push(`- **CSPR → ${symbol}:** quote unavailable on testnet`);
    }
  }

  lines.push(
    "",
    "Quotes include pool price impact. To execute, say e.g. **\"Swap 10 CSPR for sCSPR\"**.",
  );
  return lines.join("\n");
}

export function parseActionAdviceIntent(_message: string): boolean {
  // Action advice requires portfolio + opportunity synthesis — use LLM + tools.
  return false;
}

export function parseOpportunitiesIntent(_message: string): boolean {
  // Opportunity scans go through LLM so the model can reason over results.
  return false;
}

export function formatPortfolioReply(portfolio: AgentPortfolio): string {
  const native =
    portfolio.nativeCspr.balanceHuman ?? portfolio.nativeCspr.balance ?? "0";
  const lines = [`Your operating wallet holds **${native} CSPR** (native).`];

  if (portfolio.totalValueUsd != null && portfolio.totalValueUsd > 0) {
    lines.push(`Estimated total portfolio value: **~$${portfolio.totalValueUsd.toFixed(2)} USD**.`);
  }

  if (portfolio.tokens.length === 0) {
    lines.push("No non-zero CEP-18 token balances detected.");
  } else {
    lines.push("", "**CEP-18 token balances:**");
    for (const token of portfolio.tokens) {
      const bal = token.balanceHuman ?? token.balance;
      const usd =
        token.valueUsd != null ? ` (~$${token.valueUsd.toFixed(2)})` : "";
      lines.push(`- **${token.symbol}**: ${bal}${usd}`);
    }
  }

  return lines.join("\n");
}

function parseBalanceNum(human?: string | null): number {
  if (!human) return 0;
  return Number(String(human).replace(/,/g, "")) || 0;
}

function spendCapCspr(agent: Agent): number {
  const motes = agent.spendCapPerAction;
  if (typeof motes === "bigint") {
    return Number(motes) / 1_000_000_000;
  }
  return Number(motes) / 1_000_000_000 || 0;
}

async function fetchSwapQuotePreview(
  agent: Agent,
  amount: number,
  tokenIn: string,
  tokenOut: string,
): Promise<string | null> {
  try {
    const raw = await callCsprTradeMcp(
      "get_quote",
      {
        token_in: tokenIn,
        token_out: tokenOut,
        amount: String(amount),
        type: "exact_in",
      },
      agent.operatingPublicKey,
    );
    const obj =
      raw && typeof raw === "object" && !Array.isArray(raw)
        ? (raw as Record<string, unknown>)
        : null;
    if (!obj) return null;

    const amountOut =
      obj.amountOutFormatted ??
      obj.amount_out_formatted ??
      obj.amount_out ??
      obj.amountOut;
    const impact =
      obj.priceImpact ?? obj.price_impact ?? obj.priceImpactPercent;

    if (amountOut == null) return null;
    const impactStr =
      impact != null ? ` (${Number(impact).toFixed(2)}% price impact)` : "";
    return `Quote: **${amount} ${tokenIn} → ${amountOut} ${tokenOut}**${impactStr}`;
  } catch {
    return null;
  }
}

export async function buildActionAdviceReply(
  portfolio: AgentPortfolio,
  opportunities: Opportunity[],
  agent: Agent,
): Promise<string> {
  const cspr = parseBalanceNum(
    portfolio.nativeCspr.balanceHuman ?? portfolio.nativeCspr.balance,
  );
  const scsprRow = portfolio.tokens.find(
    (t) => t.symbol.toUpperCase() === "SCSPR",
  );
  const scspr = parseBalanceNum(scsprRow?.balanceHuman ?? scsprRow?.balance);
  const wusdtRow = portfolio.tokens.find(
    (t) => t.symbol.toUpperCase() === "WUSDT",
  );
  const wusdt = parseBalanceNum(wusdtRow?.balanceHuman ?? wusdtRow?.balance);

  const top = opportunities[0];
  const lines: string[] = [
    "**Recommendation for your wallet:**",
    "",
    `You hold **${cspr.toFixed(2)} CSPR** (native), **${scspr.toFixed(2)} sCSPR**, and **${wusdt.toFixed(4)} WUSDT**.`,
  ];

  if (!top) {
    lines.push(
      "",
      "No strong DeFi signals right now. I'd **hold** and keep gas CSPR untouched until a clearer edge appears.",
    );
    return lines.join("\n");
  }

  const totalCsprExposure = cspr + scspr;
  const scsprSharePct =
    totalCsprExposure > 0 ? (scspr / totalCsprExposure) * 100 : 0;
  const cap = spendCapCspr(agent);
  const gasBuffer = 5;
  let swapAmount = Math.min(
    Math.max(cspr - gasBuffer, 0) * 0.15,
    cspr - gasBuffer,
  );
  if (cap > 0) swapAmount = Math.min(swapAmount, cap);
  swapAmount = Math.round(Math.max(swapAmount, 0) * 100) / 100;

  const scsprOpp = opportunities.find((o) =>
    /sCSPR|liquid staking/i.test(`${o.title} ${o.description}`),
  );
  const lpOpp = opportunities.find((o) => /LP pool/i.test(o.title));

  if (scsprOpp && scsprSharePct < 30 && swapAmount >= 1 && cspr > gasBuffer) {
    lines.push(
      "",
      `**Action I'd take:** Swap **${swapAmount} CSPR → sCSPR** on CSPR.trade.`,
      `- **Why:** ${scsprOpp.description.replace(/\s*\([^)]*\)\s*$/, "").trim()}`,
      `- **Positioning:** Only ~${scsprSharePct.toFixed(0)}% of your CSPR stack is in sCSPR today — you're underweight liquid-stake yield.`,
      `- **Risk:** Keep **≥${gasBuffer} CSPR** for gas; don't touch your existing **${scspr.toFixed(2)} sCSPR**.`,
    );

    const quote = await fetchSwapQuotePreview(
      agent,
      swapAmount,
      "CSPR",
      "sCSPR",
    );
    if (quote) lines.push(`- **Live quote:** ${quote.replace("Quote: ", "")}`);

    if (wusdt >= 1) {
      lines.push(
        `- **WUSDT:** At **${wusdt.toFixed(2)} WUSDT**, consider a stable pair LP only if you add more size; otherwise hold.`,
      );
    } else if (wusdt > 0) {
      lines.push(
        `- **WUSDT (${wusdt.toFixed(4)}):** Too small to deploy meaningfully — ignore for now.`,
      );
    }

    if (lpOpp && scsprSharePct >= 15) {
      lines.push(
        "",
        `**Alternative (if you don't want more sCSPR):** Review **LP add-liquidity** — ${lpOpp.description}`,
      );
    }

    lines.push(
      "",
      `To execute, say: **"Swap ${swapAmount} CSPR for sCSPR"**`,
    );
    return lines.join("\n");
  }

  if (scsprSharePct >= 30 && lpOpp) {
    lines.push(
      "",
      "**Action I'd take:** **Hold sCSPR** — you're already well allocated (~" +
        `${scsprSharePct.toFixed(0)}% of CSPR exposure).`,
      `- **Next step:** Explore **LP on an active pool** — ${lpOpp.description}`,
      `- Use a small slice (≤10% of portfolio) only after checking \`get_pairs\` and IL.`,
    );
    if (cspr > gasBuffer + 10) {
      lines.push(
        `- Optional: deploy **${Math.min(10, cspr - gasBuffer).toFixed(0)} CSPR** into a CSPR/sCSPR or stable LP if fees justify it.`,
      );
    }
    return lines.join("\n");
  }

  lines.push(
    "",
    `**Action I'd take:** Pursue **${top.title}**.`,
    `- ${top.description}`,
    `- Align size with your spend cap${cap > 0 ? ` (${cap} CSPR per action)` : ""} and keep gas CSPR in reserve.`,
  );
  return lines.join("\n");
}

export function formatOpportunitiesReply(
  opportunities: Opportunity[],
  agent: Agent,
): string {
  if (opportunities.length === 0) {
    return "No ranked DeFi opportunities right now on testnet. Your wallet is ready — check back after new pools or rate moves.";
  }

  return [
    "**Live opportunity scan:**",
    formatOpportunitiesForPrompt(opportunities, 5),
    "",
    "_Ask **\"what action should I take?\"** for a personalized recommendation based on your wallet._",
  ].join("\n");
}

export async function runDirectOperatorPortfolio(agent: Agent): Promise<string> {
  const portfolio = await fetchAgentPortfolio(agent.operatingPublicKey);
  return formatPortfolioReply(portfolio);
}

export async function runDirectOperatorActionAdvice(
  agent: Agent,
): Promise<string> {
  const [portfolio, opportunities] = await Promise.all([
    fetchAgentPortfolio(agent.operatingPublicKey),
    scanOpportunities({
      agentId: agent.id,
      domain: agent.domain,
      mission: agent.mission,
      operatingPublicKey: agent.operatingPublicKey,
    }),
  ]);
  return buildActionAdviceReply(portfolio, opportunities, agent);
}

export async function runDirectOperatorOpportunities(agent: Agent): Promise<string> {
  const opportunities = await scanOpportunities({
    agentId: agent.id,
    domain: agent.domain,
    mission: agent.mission,
    operatingPublicKey: agent.operatingPublicKey,
  });
  return formatOpportunitiesReply(opportunities, agent);
}

export async function runDirectOperatorTokenBalance(
  agent: Agent,
  token: string,
): Promise<string> {
  const portfolio = await fetchAgentPortfolio(agent.operatingPublicKey);
  const upper = token.toUpperCase();

  if (upper === "CSPR") {
    const native =
      portfolio.nativeCspr.balanceHuman ?? portfolio.nativeCspr.balance ?? "0";
    return `You currently hold **${native} CSPR** in your operating wallet.`;
  }

  const match = portfolio.tokens.find(
    (t) => t.symbol.toUpperCase() === upper,
  );
  if (match) {
    const bal = match.balanceHuman ?? match.balance;
    return `You currently hold **${bal} ${match.symbol}** in your operating wallet.`;
  }

  const raw = await callCsprTradeMcp(
    "get_token_balance",
    { token },
    agent.operatingPublicKey,
  );

  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null;

  const balance =
    (obj &&
      String(
        obj.balanceFormatted ?? obj.balance_formatted ?? obj.balance ?? "",
      )) ||
    "";

  if (!balance || balance === "0") {
    return `No **${token}** balance found in your operating wallet (or balance is zero).`;
  }

  return `You currently hold **${balance} ${token}** in your operating wallet.`;
}
