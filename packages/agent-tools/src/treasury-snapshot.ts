import { callCsprTradeMcp } from "./cspr-trade-mcp";
import { getWalletBalance, normalizeCasperPublicKey } from "./casper-data";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function pickNumber(
  obj: Record<string, unknown>,
  ...keys: string[]
): number | undefined {
  for (const key of keys) {
    const v = obj[key];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() && !Number.isNaN(Number(v))) {
      return Number(v);
    }
  }
  return undefined;
}

export interface TreasurySnapshot {
  treasuryValueCspr: number;
  balanceMotes: string;
  source: "portfolio" | "native";
}

export function treasurySnapshotPayload(
  snapshot: TreasurySnapshot,
): Record<string, unknown> {
  return {
    treasuryValueCspr: snapshot.treasuryValueCspr,
    balanceMotes: snapshot.balanceMotes,
    endingBalanceMotes: snapshot.balanceMotes,
    treasurySource: snapshot.source,
  };
}

/** Portfolio value in CSPR when available; otherwise native CSPR wallet balance. */
export async function fetchTreasurySnapshotCspr(
  operatingPublicKey: string,
): Promise<TreasurySnapshot> {
  const pk = normalizeCasperPublicKey(operatingPublicKey);

  let balanceMotes = BigInt(0);
  try {
    const wallet = await getWalletBalance(pk);
    if (wallet.balanceMotes != null) {
      balanceMotes = BigInt(wallet.balanceMotes);
    }
  } catch {
    /* fall through */
  }

  try {
    const raw = await callCsprTradeMcp(
      "get_portfolio_value",
      { currency: "CSPR" },
      pk,
    );
    const obj = asRecord(raw);
    const value = obj
      ? pickNumber(
          obj,
          "total_value_cspr",
          "totalValueCspr",
          "value",
          "total",
          "total_value",
        )
      : undefined;
    if (value != null && Number.isFinite(value)) {
      return {
        treasuryValueCspr: value,
        balanceMotes: balanceMotes.toString(),
        source: "portfolio",
      };
    }
  } catch {
    /* fall through */
  }

  return {
    treasuryValueCspr: Number(balanceMotes) / 1e9,
    balanceMotes: balanceMotes.toString(),
    source: "native",
  };
}
