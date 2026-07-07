import {
  CsprTradeClient,
  computeOptimalLiquidityAmounts,
  getNetworkConfig,
  type Pair,
  type QuoteType,
} from "@make-software/cspr-trade-mcp-sdk";
import { normalizeCasperPublicKey } from "./casper-data";
import { enrichCsprTradeArgs } from "./cspr-trade-mcp-args";

export type CsprTradeNetwork = "mainnet" | "testnet";

let clientInstance: CsprTradeClient | null = null;

export function resolveCsprTradeNetwork(): CsprTradeNetwork {
  const chain = process.env.CASPER_CHAIN ?? "casper-test";
  return chain === "casper" ? "mainnet" : "testnet";
}

export function getCsprTradeClient(): CsprTradeClient {
  if (!clientInstance) {
    clientInstance = new CsprTradeClient({
      network: resolveCsprTradeNetwork(),
    });
  }
  return clientInstance;
}

function str(
  args: Record<string, unknown>,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const v = args[key];
    if (typeof v === "string" && v.trim()) return v;
  }
  return undefined;
}

function num(args: Record<string, unknown>, key: string): number | undefined {
  const v = args[key];
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() && !Number.isNaN(Number(v))) {
    return Number(v);
  }
  return undefined;
}

function normalizePackageHash(hash: string): string {
  return hash.replace(/^hash-/, "").toLowerCase();
}

function findPairForTokens(
  pairs: Pair[],
  tokenAPackageHash: string,
  tokenBPackageHash: string,
  wcsprPackageHash: string,
): Pair | null {
  const resolvedA = normalizePackageHash(
    tokenAPackageHash === "cspr" ? wcsprPackageHash : tokenAPackageHash,
  );
  const resolvedB = normalizePackageHash(
    tokenBPackageHash === "cspr" ? wcsprPackageHash : tokenBPackageHash,
  );

  return (
    pairs.find((pair) => {
      const t0 = normalizePackageHash(pair.token0.packageHash);
      const t1 = normalizePackageHash(pair.token1.packageHash);
      return (
        (t0 === resolvedA && t1 === resolvedB) ||
        (t0 === resolvedB && t1 === resolvedA)
      );
    }) ?? null
  );
}

function orientReservesForTokens(
  pair: Pair,
  tokenAPackageHash: string,
  tokenADecimals: number,
  tokenBDecimals: number,
  wcsprPackageHash: string,
): [string, string, number, number] {
  const resolvedA = normalizePackageHash(
    tokenAPackageHash === "cspr" ? wcsprPackageHash : tokenAPackageHash,
  );
  const t0 = normalizePackageHash(pair.token0.packageHash);
  if (t0 === resolvedA) {
    return [pair.reserve0, pair.reserve1, tokenADecimals, tokenBDecimals];
  }
  return [pair.reserve1, pair.reserve0, tokenADecimals, tokenBDecimals];
}

function mapOptimalLiquidityResult(result: {
  amountA: string;
  amountB: string;
  estimatedPoolSharePct: string;
  isNewPool: boolean;
}): Record<string, unknown> {
  return {
    amount_a: result.amountA,
    amount_b: result.amountB,
    amountA: result.amountA,
    amountB: result.amountB,
    estimated_pool_share_pct: result.estimatedPoolSharePct,
    is_new_pool: result.isNewPool,
  };
}

/**
 * SDK getOptimalLiquidityAmounts calls getPositions('') which fails API validation.
 * Compute optimal amounts locally from pair reserves instead.
 */
async function resolveOptimalLiquidityAmounts(
  client: CsprTradeClient,
  args: Record<string, unknown>,
  operatingPublicKey?: string,
): Promise<unknown> {
  const tokenASymbol = str(args, "token_a");
  const tokenBSymbol = str(args, "token_b");
  const amountA = str(args, "amount_a");
  const amountB = str(args, "amount_b");

  if (!tokenASymbol || !tokenBSymbol) {
    return { error: "token_a and token_b are required" };
  }
  if (!amountA && !amountB) {
    return { error: "amount_a or amount_b is required" };
  }

  const [tokenA, tokenB, pairsResult] = await Promise.all([
    client.resolveToken(tokenASymbol),
    client.resolveToken(tokenBSymbol),
    client.getPairs({ pageSize: 100 }),
  ]);

  const network = getNetworkConfig(resolveCsprTradeNetwork());
  const wcsprHash = network.wcsprPackageHash;
  const pair = findPairForTokens(
    pairsResult.data,
    tokenA.id === "cspr" ? "cspr" : tokenA.packageHash,
    tokenB.id === "cspr" ? "cspr" : tokenB.packageHash,
    wcsprHash,
  );

  if (!pair) {
    return mapOptimalLiquidityResult({
      amountA: amountA ?? amountB ?? "0",
      amountB: amountB ?? "0",
      estimatedPoolSharePct: "100.00",
      isNewPool: true,
    });
  }

  const [reserveA, reserveB, decimalsA, decimalsB] = orientReservesForTokens(
    pair,
    tokenA.id === "cspr" ? "cspr" : tokenA.packageHash,
    tokenA.decimals,
    tokenB.decimals,
    wcsprHash,
  );

  let lpSupply = "1000000000";
  if (operatingPublicKey) {
    try {
      const positions = await client.getLiquidityPositions(operatingPublicKey);
      const match = positions.find(
        (p) =>
          normalizePackageHash(p.pairContractPackageHash) ===
          normalizePackageHash(pair.contractPackageHash),
      );
      if (match?.pairLpTokensTotalSupply) {
        lpSupply = match.pairLpTokensTotalSupply;
      }
    } catch {
      /* optional enrichment */
    }
  }

  if (amountB && !amountA) {
    const inverted = computeOptimalLiquidityAmounts(
      reserveB,
      reserveA,
      amountB,
      decimalsB,
      decimalsA,
      lpSupply,
    );
    return mapOptimalLiquidityResult({
      amountA: inverted.amountB,
      amountB: inverted.amountA,
      estimatedPoolSharePct: inverted.estimatedPoolSharePct,
      isNewPool: inverted.isNewPool,
    });
  }

  const result = computeOptimalLiquidityAmounts(
    reserveA,
    reserveB,
    amountA ?? "0",
    decimalsA,
    decimalsB,
    lpSupply,
  );
  return mapOptimalLiquidityResult(result);
}

function bundleToMcpResult(bundle: {
  transactionJson: string;
  summary: string;
  estimatedGasCost?: string;
  warnings?: string[];
  approvalsRequired?: Array<{
    transactionJson: string;
    summary: string;
  }>;
}): unknown {
  return {
    unsigned_deploy_json: bundle.transactionJson,
    summary: bundle.summary,
    estimated_gas_cost: bundle.estimatedGasCost,
    warnings: bundle.warnings ?? [],
    approvals_required: bundle.approvalsRequired?.map((a) => ({
      unsigned_deploy_json: a.transactionJson,
      summary: a.summary,
    })),
  };
}

/** Map MCP-style tool names + snake_case args to CSPR.trade SDK calls. */
export async function callCsprTradeSdk(
  toolName: string,
  args: Record<string, unknown> = {},
  operatingPublicKey?: string,
): Promise<unknown> {
  const enriched = operatingPublicKey
    ? enrichCsprTradeArgs(toolName, args, operatingPublicKey)
    : args;

  const client = getCsprTradeClient();

  try {
    switch (toolName) {
      case "get_tokens":
        return await client.getTokens(str(enriched, "currency"));

      case "get_pairs":
        return await client.getPairs({
          page: num(enriched, "page"),
          pageSize: num(enriched, "page_size"),
          orderBy: str(enriched, "order_by") as
            | "timestamp"
            | "reserve0"
            | "reserve1"
            | undefined,
          orderDirection: str(enriched, "order_direction") as
            | "asc"
            | "desc"
            | undefined,
          currency: str(enriched, "currency"),
        });

      case "get_pair_details":
        return await client.getPairDetails(
          str(enriched, "pair")!,
          str(enriched, "currency"),
        );

      case "get_quote":
        return await client.getQuote({
          tokenIn: str(enriched, "token_in")!,
          tokenOut: str(enriched, "token_out")!,
          amount: str(enriched, "amount")!,
          type: str(enriched, "type") as QuoteType,
        });

      case "get_currencies":
        return await client.getCurrencies();

      case "get_pair_price_history":
        return await client.getPairPriceHistory(
          str(enriched, "pair")!,
          str(enriched, "interval") as "1h" | "4h" | "1d" | undefined,
          num(enriched, "limit"),
        );

      case "get_token_price_history":
        return await client.getTokenPriceHistory(
          str(enriched, "token")!,
          str(enriched, "interval") as "1h" | "4h" | "1d" | undefined,
          num(enriched, "limit"),
        );

      case "analyze_trade":
        return await client.analyzeTrade({
          tokenIn: str(enriched, "token_in")!,
          tokenOut: str(enriched, "token_out")!,
          amount: str(enriched, "amount")!,
        });

      case "estimate_price_impact":
        return await client.estimatePriceImpact({
          tokenIn: str(enriched, "token_in")!,
          tokenOut: str(enriched, "token_out")!,
          amount: str(enriched, "amount")!,
        });

      case "estimate_slippage":
        return await client.estimateSlippage({
          tokenIn: str(enriched, "token_in")!,
          tokenOut: str(enriched, "token_out")!,
          amount: str(enriched, "amount")!,
          slippageToleranceBps: num(enriched, "slippage_bps"),
        });

      case "optimal_liquidity_amounts":
        return await resolveOptimalLiquidityAmounts(
          client,
          enriched,
          operatingPublicKey,
        );

      case "get_native_cspr_balance": {
        const pk =
          str(enriched, "account_public_key") ??
          (operatingPublicKey
            ? normalizeCasperPublicKey(operatingPublicKey)
            : undefined);
        if (!pk) return { error: "account_public_key required" };
        return await client.getNativeCsprBalance(pk);
      }

      case "get_token_balance": {
        const pk =
          str(enriched, "account_public_key") ??
          (operatingPublicKey
            ? normalizeCasperPublicKey(operatingPublicKey)
            : undefined);
        if (!pk) return { error: "account_public_key required" };
        return await client.getTokenBalance(pk, str(enriched, "token"));
      }

      case "get_liquidity_positions": {
        const pk =
          str(enriched, "account_public_key") ??
          (operatingPublicKey
            ? normalizeCasperPublicKey(operatingPublicKey)
            : undefined);
        if (!pk) return { error: "account_public_key required" };
        return await client.getLiquidityPositions(
          pk,
          str(enriched, "currency"),
        );
      }

      case "get_impermanent_loss": {
        const pk =
          str(enriched, "account_public_key") ??
          (operatingPublicKey
            ? normalizeCasperPublicKey(operatingPublicKey)
            : undefined);
        if (!pk) return { error: "account_public_key required" };
        return await client.getImpermanentLoss(
          pk,
          str(enriched, "pair")!,
        );
      }

      case "get_portfolio_value": {
        const pk =
          str(enriched, "account_public_key") ??
          (operatingPublicKey
            ? normalizeCasperPublicKey(operatingPublicKey)
            : undefined);
        if (!pk) return { error: "account_public_key required" };
        return await client.getPortfolioValue(pk, str(enriched, "currency"));
      }

      case "get_position_status": {
        const pk =
          str(enriched, "account_public_key") ??
          (operatingPublicKey
            ? normalizeCasperPublicKey(operatingPublicKey)
            : undefined);
        if (!pk) return { error: "account_public_key required" };
        return await client.getPositionStatus(
          pk,
          str(enriched, "pair_contract_package_hash"),
        );
      }

      case "get_swap_history":
        return await client.getSwapHistory({
          publicKey: str(enriched, "public_key"),
          pairContractPackageHash: str(enriched, "pair"),
          page: num(enriched, "page"),
          pageSize: num(enriched, "page_size"),
        });

      case "build_swap":
        return bundleToMcpResult(
          await client.buildSwap({
            tokenIn: str(enriched, "token_in")!,
            tokenOut: str(enriched, "token_out")!,
            amount: str(enriched, "amount")!,
            type: str(enriched, "type") as QuoteType,
            slippageBps: num(enriched, "slippage_bps"),
            deadlineMinutes: num(enriched, "deadline_minutes"),
            senderPublicKey: str(enriched, "sender_public_key")!,
            tokenInBalance: str(enriched, "token_in_balance"),
          }),
        );

      case "build_approve_token": {
        const tokenId = str(enriched, "token")!;
        const token = await client.resolveToken(tokenId);
        const network = getNetworkConfig(resolveCsprTradeNetwork());
        return bundleToMcpResult(
          await client.buildApproval({
            tokenContractPackageHash: token.packageHash,
            spenderPackageHash:
              str(enriched, "spender") ?? network.routerPackageHash,
            amount: str(enriched, "amount")!,
            senderPublicKey: str(enriched, "sender_public_key")!,
          }),
        );
      }

      case "build_add_liquidity":
        return bundleToMcpResult(
          await client.buildAddLiquidity({
            tokenA: str(enriched, "token_a")!,
            tokenB: str(enriched, "token_b")!,
            amountA: str(enriched, "amount_a")!,
            amountB: str(enriched, "amount_b")!,
            slippageBps: num(enriched, "slippage_bps"),
            deadlineMinutes: num(enriched, "deadline_minutes"),
            senderPublicKey: str(enriched, "sender_public_key")!,
            tokenABalance: str(enriched, "token_a_balance"),
            tokenBBalance: str(enriched, "token_b_balance"),
          }),
        );

      case "build_remove_liquidity":
        return bundleToMcpResult(
          await client.buildRemoveLiquidity({
            pairContractPackageHash: str(enriched, "pair")!,
            percentage: num(enriched, "percentage")!,
            slippageBps: num(enriched, "slippage_bps"),
            deadlineMinutes: num(enriched, "deadline_minutes"),
            senderPublicKey: str(enriched, "sender_public_key")!,
          }),
        );

      case "submit_transaction":
        return await client.submitTransaction(
          str(enriched, "signed_deploy_json")!,
        );

      default:
        return { error: `Unknown CSPR.trade tool: ${toolName}` };
    }
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      tool: toolName,
    };
  }
}

export const CSPR_TRADE_SDK_TOOLS = [
  { name: "get_tokens", description: "List tradable tokens" },
  { name: "get_pairs", description: "List trading pairs" },
  { name: "get_pair_details", description: "Pair details" },
  { name: "get_quote", description: "Swap quote" },
  { name: "get_currencies", description: "Fiat currencies" },
  { name: "get_pair_price_history", description: "Pair OHLCV" },
  { name: "get_token_price_history", description: "Token OHLCV" },
  { name: "analyze_trade", description: "Trade analysis" },
  { name: "estimate_price_impact", description: "Price impact estimate" },
  { name: "estimate_slippage", description: "Slippage estimate" },
  { name: "optimal_liquidity_amounts", description: "LP amount calculator" },
  { name: "get_native_cspr_balance", description: "Native CSPR balance" },
  { name: "get_token_balance", description: "CEP-18 token balance" },
  { name: "get_liquidity_positions", description: "LP positions" },
  { name: "get_impermanent_loss", description: "Impermanent loss" },
  { name: "get_portfolio_value", description: "Portfolio value" },
  { name: "get_position_status", description: "Position status" },
  { name: "get_swap_history", description: "Swap history" },
  { name: "build_swap", description: "Build unsigned swap" },
  { name: "build_approve_token", description: "Build token approval" },
  { name: "build_add_liquidity", description: "Build add liquidity" },
  { name: "build_remove_liquidity", description: "Build remove liquidity" },
] as const;
