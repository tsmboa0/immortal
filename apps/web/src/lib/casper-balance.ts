/**
 * Parse balance (motes) from CSPR.cloud REST responses.
 *
 * Balance endpoint returns `{ "data": 1000000000000 }` where `data` is motes.
 * Account entity responses use `{ "data": { "balance": "..." } }`.
 */
export function parseCsprCloudBalanceMotes(json: unknown): bigint {
  if (!json || typeof json !== "object") return BigInt(0);

  const root = json as Record<string, unknown>;
  const data = root.data;

  if (typeof data === "number" || typeof data === "string") {
    return BigInt(data);
  }

  if (data && typeof data === "object") {
    const account = data as Record<string, unknown>;
    if (account.balance != null) return BigInt(String(account.balance));
    if (account.motes != null) return BigInt(String(account.motes));
  }

  if (root.balance != null) return BigInt(String(root.balance));
  if (root.motes != null) return BigInt(String(root.motes));

  return BigInt(0);
}

export function formatCsprFromMotes(motes: bigint | string | number, decimals = 4): string {
  return (Number(BigInt(motes)) / 1e9).toFixed(decimals);
}

export function motesToCspr(motes: bigint | string | number): number {
  return Number(BigInt(motes)) / 1e9;
}

function trimMaxDecimals(value: number, maxDecimals: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

/**
 * Human-friendly CSPR display.
 * Under 10k: comma-separated (1,000 · 1,150). From 10k: compact k/M.
 */
export function formatCsprDisplay(amount: number, compact = true): string {
  if (!Number.isFinite(amount)) return "0";

  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";

  if (compact && abs >= 1_000_000) {
    const v = abs / 1_000_000;
    return `${sign}${trimMaxDecimals(v, v >= 100 ? 0 : v >= 10 ? 1 : 2)}M`;
  }

  if (compact && abs >= 10_000) {
    const v = abs / 1_000;
    return `${sign}${trimMaxDecimals(v, v >= 100 ? 0 : 1)}k`;
  }

  if (abs >= 1) {
    const hasFraction = abs % 1 !== 0;
    return (
      sign +
      abs.toLocaleString("en-US", {
        minimumFractionDigits: 0,
        maximumFractionDigits: hasFraction ? 2 : 0,
      })
    );
  }

  return (
    sign +
    abs.toLocaleString("en-US", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 4,
    })
  );
}

/** Full precision for tooltips / copy (e.g. 1,000.0000) */
export function formatCsprFull(amount: number): string {
  if (!Number.isFinite(amount)) return "0";
  return amount.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  });
}

export function formatCsprSigned(amount: number, compact = true): string {
  const prefix = amount > 0 ? "+" : amount < 0 ? "-" : "";
  return `${prefix}${formatCsprDisplay(Math.abs(amount), compact)}`;
}

export async function fetchAccountBalanceMotes(
  publicKey: string,
  apiKey: string,
): Promise<bigint> {
  const res = await fetch(
    `https://api.testnet.cspr.cloud/accounts/${publicKey}/balance`,
    { headers: { authorization: apiKey }, next: { revalidate: 15 } },
  );
  if (!res.ok) return BigInt(0);
  const json = await res.json();
  return parseCsprCloudBalanceMotes(json);
}
