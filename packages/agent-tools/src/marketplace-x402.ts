import { callCsprTradeMcp } from "./cspr-trade-mcp";
import { normalizeCasperPublicKey } from "./casper-data";
import { parseCsprHuman } from "./spend-limits";
import { buildX402WcsprWrapDeploy } from "./wcspr-wrap";
import type { AgentToolContext } from "./types";

const CSPR_MOTES = 1_000_000_000n;

function resolveX402WcsprPackageHash(): string {
  return (
    process.env.X402_ASSET_PACKAGE ??
    "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e"
  ).replace(/^hash-/, "");
}

function parsePriceHintCspr(priceHint?: string | null): number {
  if (!priceHint) return 0.25;
  const match = priceHint.match(/(\d+(?:\.\d+)?)/);
  return match ? parseCsprHuman(match[1]) : 0.25;
}

async function fetchWcsprBalanceHuman(ctx: AgentToolContext): Promise<number> {
  const assetHash = resolveX402WcsprPackageHash();
  const raw = await callCsprTradeMcp(
    "get_token_balance",
    { token: assetHash },
    ctx.operatingPublicKey,
  );

  if (Array.isArray(raw)) {
    const row = raw.find((t) => {
      const pkg = String(
        (t as { contractPackageHash?: string }).contractPackageHash ?? "",
      )
        .replace(/^hash-/, "")
        .toLowerCase();
      return pkg === assetHash.toLowerCase();
    }) as { balanceHuman?: string; balance?: string } | undefined;
    return parseCsprHuman(row?.balanceHuman ?? row?.balance ?? "0");
  }

  if (raw && typeof raw === "object" && "tokens" in raw) {
    const tokens = (
      raw as {
        tokens: Array<{
          symbol: string;
          contractPackageHash?: string;
          balanceHuman?: string;
          balance?: string;
        }>;
      }
    ).tokens;
    const row = tokens.find(
      (t) =>
        t.contractPackageHash?.replace(/^hash-/, "").toLowerCase() ===
        assetHash.toLowerCase(),
    );
    return parseCsprHuman(row?.balanceHuman ?? row?.balance ?? "0");
  }

  return 0;
}

/** Acquire x402 WCSPR (production testnet asset) via pre_deposit session wrap. */
export async function ensureWcsprForPurchase(
  ctx: AgentToolContext,
  requiredWcspr: number,
): Promise<{ ok: boolean; error?: string; wcsprBalance?: number }> {
  const balance = await fetchWcsprBalanceHuman(ctx);
  if (balance >= requiredWcspr) {
    return { ok: true, wcsprBalance: balance };
  }

  if (!ctx.signAndSubmit) {
    return {
      ok: false,
      error: "Insufficient WCSPR and wallet signing not configured",
      wcsprBalance: balance,
    };
  }

  const deficit = Math.max(requiredWcspr - balance, 0.1);
  const wrapAmount = Math.ceil(deficit * 1.05 * 100) / 100;

  try {
    const wrapJson = await buildX402WcsprWrapDeploy({
      publicKeyHex: normalizeCasperPublicKey(ctx.operatingPublicKey),
      amountCspr: String(wrapAmount),
    });
    await ctx.signAndSubmit(wrapJson);
  } catch (wrapError) {
    const message =
      wrapError instanceof Error
        ? wrapError.message
        : "Could not wrap CSPR into WCSPR for marketplace purchase";
    return {
      ok: false,
      error: `${message}. Fund the agent with x402 WCSPR (${resolveX402WcsprPackageHash()}) or add scripts/assets/pre_deposit.wasm.`,
      wcsprBalance: balance,
    };
  }

  const after = await fetchWcsprBalanceHuman(ctx);
  if (after < requiredWcspr) {
    return {
      ok: false,
      error: `WCSPR balance ${after} still below required ${requiredWcspr}`,
      wcsprBalance: after,
    };
  }

  return { ok: true, wcsprBalance: after };
}

export function priceHintToMotes(priceHint?: string | null): bigint {
  const cspr = parsePriceHintCspr(priceHint);
  return BigInt(Math.round(cspr * Number(CSPR_MOTES)));
}
