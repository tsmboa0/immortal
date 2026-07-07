import { getCasperExplorerTxUrl } from "../casper-tx";
import type { AgentToolContext } from "../types";
import { clampCsprSpendForContext, parseCsprHuman } from "../spend-limits";
import {
  getMarket,
  quoteParimutuelPayout,
  resolveGuruConfig,
} from "./config";
import { buildGuruClaimDeploy, buildGuruPredictDeployAsync } from "./deploy";

export interface GuruPredictResult {
  ok: boolean;
  marketId?: number;
  outcomeIndex?: number;
  betCspr?: string;
  quote?: unknown;
  txHash?: string;
  explorerUrl?: string;
  clamp?: unknown;
  error?: string;
  step?: string;
}

export async function executeAgentPredict(
  ctx: AgentToolContext,
  params: {
    market_id: number;
    outcome_index: number;
    bet_cspr?: string;
  },
): Promise<GuruPredictResult> {
  const config = resolveGuruConfig();
  const requested = parseCsprHuman(params.bet_cspr ?? "0");
  const clamp = await clampCsprSpendForContext(ctx, requested, {
    defaultIfInvalid: true,
  });

  let betCspr = clamp.amountCspr;
  if (betCspr > config.maxBetCspr) {
    betCspr = config.maxBetCspr;
  }
  if (betCspr <= 0) {
    return {
      ok: false,
      step: "spend_limit",
      error: clamp.reason ?? "insufficient_balance",
      clamp,
    };
  }

  const betHuman = betCspr.toString();

  try {
    const market = await getMarket(params.market_id);
    const quote =
      market.outcomeVolumes && market.outcomeVolumes.length > 0
        ? quoteParimutuelPayout({
            betCspr,
            outcomeIndex: params.outcome_index,
            outcomeVolumesMotes: market.outcomeVolumes,
          })
        : undefined;

    const unsignedJson = await buildGuruPredictDeployAsync({
      publicKeyHex: ctx.operatingPublicKey,
      marketId: params.market_id,
      outcomeIndex: params.outcome_index,
      betCspr: betHuman,
    });

    if (!ctx.signAndSubmit) {
      return { ok: false, step: "sign", error: "Wallet signing not configured" };
    }

    const { txHash } = await ctx.signAndSubmit(unsignedJson);

    return {
      ok: true,
      marketId: params.market_id,
      outcomeIndex: params.outcome_index,
      betCspr: betHuman,
      quote,
      txHash,
      explorerUrl: getCasperExplorerTxUrl(txHash),
      clamp,
    };
  } catch (error) {
    return {
      ok: false,
      step: "predict",
      error: error instanceof Error ? error.message : String(error),
      clamp,
    };
  }
}

export async function executeAgentClaimPayout(
  ctx: AgentToolContext,
  params: { market_id: number },
): Promise<GuruPredictResult> {
  try {
    const unsignedJson = buildGuruClaimDeploy({
      publicKeyHex: ctx.operatingPublicKey,
      marketId: params.market_id,
    });
    if (!ctx.signAndSubmit) {
      return { ok: false, step: "sign", error: "Wallet signing not configured" };
    }
    const { txHash } = await ctx.signAndSubmit(unsignedJson);
    return {
      ok: true,
      marketId: params.market_id,
      txHash,
      explorerUrl: getCasperExplorerTxUrl(txHash),
    };
  } catch (error) {
    return {
      ok: false,
      step: "claim_payout",
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
