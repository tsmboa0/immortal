/** Shrink tool payloads before they enter the LLM context. */

export type CompactOptions = {
  /** Max skill body chars after frontmatter strip (matches read_skill mode). */
  skillMaxChars?: number;
};

function truncateStr(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max)}…`;
}

function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object" && "data" in value) {
    const data = (value as { data: unknown }).data;
    if (Array.isArray(data)) return data;
  }
  return [];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function compactPairs(raw: unknown): unknown {
  const rows = asArray(raw);
  if (rows.length === 0) return raw;

  return {
    count: rows.length,
    pairs: rows.slice(0, 6).map((row) => {
      const p = row as Record<string, unknown>;
      const t0 = p.token0 as Record<string, unknown> | undefined;
      const t1 = p.token1 as Record<string, unknown> | undefined;
      return {
        pair: `${t0?.symbol ?? "?"} / ${t1?.symbol ?? "?"}`,
        hash: truncateStr(
          String(p.contractPackageHash ?? p.contract_package_hash ?? ""),
          12,
        ),
      };
    }),
  };
}

function compactTokens(raw: unknown): unknown {
  const rows = Array.isArray(raw) ? raw : asArray(raw);
  if (rows.length === 0) return raw;

  return {
    count: rows.length,
    tokens: rows.slice(0, 10).map((row) => {
      const t = row as Record<string, unknown>;
      return {
        symbol: t.symbol,
        name: t.name,
      };
    }),
  };
}

function compactQuote(raw: unknown): unknown {
  const q = asRecord(raw);
  if (!q) return raw;

  const path = q.path;
  const routeHops = Array.isArray(path) ? path.length : undefined;

  return {
    amountIn: q.amountInFormatted ?? q.amountIn,
    amountOut: q.amountOutFormatted ?? q.amountOut,
    executionPrice: q.executionPrice,
    priceImpactPct: q.priceImpactPct ?? q.priceImpact,
    routeHops,
  };
}

function compactAnalyzeTrade(raw: unknown): unknown {
  const root = asRecord(raw);
  if (!root) return raw;

  const impact = asRecord(root.priceImpact);
  const slip = asRecord(root.slippage);

  return {
    priceImpactPct: impact?.priceImpactPct,
    severity: impact?.severity,
    recommendation: root.recommendation,
    expectedOut: slip?.expectedOutputFormatted ?? slip?.expectedOutput,
    minOut: slip?.minimumOutputFormatted ?? slip?.minimumOutput,
    recommendedSlippageBps: slip?.recommendedSlippageBps ?? slip?.maxSlippageBps,
  };
}

function compactPriceImpact(raw: unknown): unknown {
  const root = asRecord(raw);
  if (!root) return raw;

  return {
    priceImpactPct: root.priceImpactPct ?? root.priceImpact,
    severity: root.severity,
    executionPrice: root.executionPrice,
    spotPrice: root.spotPrice,
  };
}

function compactSlippage(raw: unknown): unknown {
  const root = asRecord(raw);
  if (!root) return raw;

  return {
    expectedOut: root.expectedOutputFormatted ?? root.expectedOutput,
    minOut: root.minimumOutputFormatted ?? root.minimumOutput,
    recommendedSlippageBps: root.recommendedSlippageBps ?? root.maxSlippageBps,
  };
}

function compactTokenBalance(raw: unknown): unknown {
  const rows = asArray(raw);
  if (rows.length === 0) return raw;

  return {
    tokens: rows.slice(0, 20).map((row) => {
      const t = row as Record<string, unknown>;
      return {
        symbol: t.symbol,
        balance: t.balanceFormatted ?? t.balance,
      };
    }),
  };
}

function compactNativeBalance(raw: unknown): unknown {
  const root = asRecord(raw);
  if (!root) return raw;

  return {
    balanceCspr: root.balanceFormatted ?? root.balanceCspr ?? root.balance,
    balanceMotes: root.balanceMotes,
  };
}

function compactLiquidityPositions(raw: unknown): unknown {
  const rows = asArray(raw);
  if (rows.length === 0) return [];

  return rows.slice(0, 8).map((row) => {
    const p = row as Record<string, unknown>;
    const t0 = p.token0 as Record<string, unknown> | undefined;
    const t1 = p.token1 as Record<string, unknown> | undefined;
    return {
      pair: `${t0?.symbol ?? "?"} / ${t1?.symbol ?? "?"}`,
      lpBalance: p.lpBalanceFormatted ?? p.lpBalance ?? p.share,
      valueUsd: p.valueUsd ?? p.totalValue,
    };
  });
}

function compactPriceHistory(raw: unknown): unknown {
  const rows = asArray(raw);
  if (rows.length === 0) return raw;

  return {
    count: rows.length,
    candles: rows.slice(-5).map((row) => {
      const c = row as Record<string, unknown>;
      return {
        time: c.timestamp ?? c.time ?? c.date,
        close: c.close ?? c.price,
        volume: c.volume,
      };
    }),
  };
}

function compactSwapHistory(raw: unknown): unknown {
  const root = asRecord(raw);
  const rows = root ? asArray(root.data ?? root.swaps ?? raw) : asArray(raw);
  if (rows.length === 0) return { count: 0, swaps: [] };

  return {
    count: root?.itemCount ?? root?.count ?? rows.length,
    swaps: rows.slice(0, 5).map((row) => {
      const s = row as Record<string, unknown>;
      return {
        tokenIn: s.tokenInSymbol ?? s.tokenIn,
        tokenOut: s.tokenOutSymbol ?? s.tokenOut,
        amountIn: s.amountInFormatted ?? s.amountIn,
        amountOut: s.amountOutFormatted ?? s.amountOut,
        timestamp: s.timestamp ?? s.time,
      };
    }),
  };
}

function compactPairDetails(raw: unknown): unknown {
  const root = asRecord(raw);
  if (!root) return raw;

  const t0 = asRecord(root.token0);
  const t1 = asRecord(root.token1);

  return {
    pair: `${t0?.symbol ?? "?"} / ${t1?.symbol ?? "?"}`,
    reserve0: root.reserve0Formatted ?? root.reserve0,
    reserve1: root.reserve1Formatted ?? root.reserve1,
    price: root.price ?? root.executionPrice,
    volume24h: root.volume24h ?? root.volume,
  };
}

function compactWalletBalance(raw: unknown): unknown {
  const root = asRecord(raw);
  if (!root) return raw;

  return {
    balanceCspr: root.balanceCspr ?? root.balance,
    balanceMotes: root.balanceMotes,
  };
}

function compactOpportunities(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const root = raw as Record<string, unknown>;
  const list = root.opportunities;
  if (!Array.isArray(list)) return raw;

  return {
    count: root.count ?? list.length,
    opportunities: list.slice(0, 5).map((item) => {
      const o = item as Record<string, unknown>;
      return {
        title: o.title,
        description: truncateStr(String(o.description ?? ""), 120),
        confidence: o.confidence,
        source: o.source,
      };
    }),
  };
}

function compactNews(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const root = raw as Record<string, unknown>;
  const articles = root.articles;
  if (!Array.isArray(articles)) return raw;

  return {
    query: root.query,
    count: root.count,
    articles: articles.slice(0, 4).map((a) => {
      const art = a as Record<string, unknown>;
      return {
        source: art.source,
        title: truncateStr(String(art.title ?? ""), 100),
        pubDate: art.pubDate,
      };
    }),
  };
}

function compactRates(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const root = raw as Record<string, unknown>;
  if ("symbols" in root) return raw;

  const rates = root.rates;
  if (!Array.isArray(rates)) return raw;

  return {
    count: root.count ?? rates.length,
    rates: rates.slice(0, 5).map((r) => {
      const row = r as Record<string, unknown>;
      return {
        symbol: row.symbol ?? row.name,
        rate: row.rate ?? row.price,
      };
    }),
  };
}

function compactMarketplace(raw: unknown): unknown {
  if (!Array.isArray(raw)) return raw;
  return raw.slice(0, 6).map((item) => {
    const l = item as Record<string, unknown>;
    return {
      id: l.id,
      name: l.name,
      priceHint: l.priceHint,
      category: l.category,
    };
  });
}

function compactValidators(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const root = raw as Record<string, unknown>;
  const validators = root.validators;
  if (!Array.isArray(validators)) return raw;

  return {
    count: root.count,
    validators: validators.slice(0, 3).map((v) => {
      const row = v as Record<string, unknown>;
      return {
        fee: row.fee,
        networkShare: row.networkShare,
        delegatorsNumber: row.delegatorsNumber,
      };
    }),
  };
}

function compactPortfolio(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const root = raw as Record<string, unknown>;
  const native = root.nativeCspr as Record<string, unknown> | undefined;
  const tokens = root.tokens;
  if (!Array.isArray(tokens)) return raw;

  return {
    nativeCspr: native
      ? {
          symbol: native.symbol ?? "CSPR",
          balanceHuman: native.balanceHuman ?? native.balance,
          valueUsd: native.valueUsd,
        }
      : undefined,
    totalValueUsd: root.totalValueUsd,
    tokenCount: tokens.length,
    tokens: tokens.slice(0, 20).map((t) => {
      const row = t as Record<string, unknown>;
      return {
        symbol: row.symbol,
        balanceHuman: row.balanceHuman ?? row.balance,
        valueUsd: row.valueUsd,
      };
    }),
  };
}

function compactSkill(raw: unknown, options?: CompactOptions): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const root = raw as Record<string, unknown>;

  if (root.cached === true) {
    return {
      path: root.path,
      cached: true,
      note:
        root.note ??
        "Already loaded this session — use prior content; do not call read_skill again.",
    };
  }

  if (typeof root.content !== "string") return raw;

  const maxChars = options?.skillMaxChars ?? 1_200;
  return {
    path: root.path,
    content: truncateStr(root.content, maxChars),
  };
}

function compactListTools(raw: unknown): unknown {
  const root = asRecord(raw);
  if (!root) return raw;

  const tools = root.tools;
  if (!Array.isArray(tools)) {
    return { network: root.network, toolCount: 0 };
  }

  return {
    network: root.network,
    toolCount: tools.length,
    tools: tools.slice(0, 12).map((t) => {
      const row = t as Record<string, unknown>;
      return { name: row.name ?? row.tool };
    }),
  };
}

function compactGenericObject(raw: unknown): unknown {
  const root = asRecord(raw);
  if (!root) return raw;
  const json = JSON.stringify(root);
  if (json.length <= 900) return root;
  return { ...root, _truncated: true, _preview: truncateStr(json, 900) };
}

function compactExecuteSwap(raw: unknown): unknown {
  const root = asRecord(raw);
  if (!root) return raw;

  return {
    ok: root.ok,
    swap: root.swap,
    pair: root.pair,
    amounts: root.amounts,
    quote: root.quote,
    clamp: root.clamp,
    txHash: root.txHash,
    explorerUrl: root.explorerUrl,
    error: root.error,
    step: root.step,
  };
}

function compactExecuteLp(raw: unknown): unknown {
  return compactExecuteSwap(raw);
}

const CSPR_TRADE_COMPACT: Record<string, (raw: unknown) => unknown> = {
  cspr_trade_get_quote: compactQuote,
  operator_execute_swap: compactExecuteSwap,
  operator_execute_add_liquidity: compactExecuteLp,
  agent_execute_swap: compactExecuteSwap,
  agent_execute_snipe: compactExecuteSwap,
  agent_execute_add_liquidity: compactExecuteLp,
  agent_execute_delta_open: compactExecuteSwap,
  agent_execute_predict: compactExecuteSwap,
  agent_execute_claim: compactExecuteSwap,
  delta_get_context: compactGenericObject,
  guru_list_markets: compactGenericObject,
  guru_get_market: compactGenericObject,
  guru_quote_predict: compactGenericObject,
  cspr_trade_analyze_trade: compactAnalyzeTrade,
  cspr_trade_estimate_price_impact: compactPriceImpact,
  cspr_trade_estimate_slippage: compactSlippage,
  cspr_trade_get_token_balance: compactTokenBalance,
  cspr_trade_get_native_cspr_balance: compactNativeBalance,
  cspr_trade_get_liquidity_positions: compactLiquidityPositions,
  cspr_trade_get_pair_price_history: compactPriceHistory,
  cspr_trade_get_token_price_history: compactPriceHistory,
  cspr_trade_get_swap_history: compactSwapHistory,
  cspr_trade_get_pair_details: compactPairDetails,
  cspr_trade_list_tools: compactListTools,
};

export function compactToolResult(
  toolName: string,
  result: unknown,
  options?: CompactOptions,
): unknown {
  if (result && typeof result === "object" && "error" in result) {
    return result;
  }

  const csprCompact = CSPR_TRADE_COMPACT[toolName];
  if (csprCompact) return csprCompact(result);

  switch (toolName) {
    case "cspr_trade_get_pairs":
      return compactPairs(result);
    case "cspr_trade_get_tokens":
      return compactTokens(result);
    case "scan_opportunities":
      return compactOpportunities(result);
    case "fetch_news":
      return compactNews(result);
    case "get_cspr_rates":
    case "get_indexed_rates_summary":
      return compactRates(result);
    case "list_marketplace":
      return compactMarketplace(result);
    case "get_validators":
      return compactValidators(result);
    case "get_portfolio":
      return compactPortfolio(result);
    case "get_wallet_balance":
      return compactWalletBalance(result);
    case "read_skill":
      return compactSkill(result, options);
    default:
      if (typeof result === "string" && result.length > 1_200) {
        return truncateStr(result, 1_200);
      }
      if (result && typeof result === "object") {
        const json = JSON.stringify(result);
        if (json.length > 1_800) {
          return { summary: truncateStr(json, 1_800), truncated: true };
        }
      }
      return result;
  }
}

export function stringifyCompactResult(result: unknown): string {
  return JSON.stringify(result);
}
