const CSPR_CLOUD = "https://api.testnet.cspr.cloud";

function apiKey(): string | undefined {
  return process.env.CSPR_CLOUD_API_KEY;
}

async function cloudGet<T>(path: string): Promise<T | null> {
  const key = apiKey();
  if (!key) return null;
  try {
    const res = await fetch(`${CSPR_CLOUD}${path}`, {
      headers: { authorization: key },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export interface AuctionMetrics {
  currentEraId: number;
  activeValidatorNumber: number;
  totalActiveEraStakeCspr: number;
}

export async function fetchAuctionMetrics(): Promise<AuctionMetrics | null> {
  const json = await cloudGet<{ data?: Record<string, unknown> }>(
    "/auction-metrics",
  );
  const data = json?.data;
  if (!data) return null;

  const eraId = Number(data.current_era_id);
  const stakeMotes = BigInt(String(data.total_active_era_stake ?? "0"));
  if (!Number.isFinite(eraId)) return null;

  return {
    currentEraId: eraId,
    activeValidatorNumber: Number(data.active_validator_number ?? 0),
    totalActiveEraStakeCspr: Number(stakeMotes) / 1e9,
  };
}

export interface ValidatorSummary {
  publicKey: string;
  fee: number;
  networkShare: number;
  totalStakeCspr: number;
  delegatorsNumber: number;
}

export async function fetchTopValidators(
  limit = 5,
): Promise<ValidatorSummary[]> {
  const metrics = await fetchAuctionMetrics();
  if (!metrics) return [];

  const json = await cloudGet<{
    data?: Array<Record<string, unknown>>;
  }>(`/validators?era_id=${metrics.currentEraId}&page_size=${limit}`);
  const rows = json?.data;
  if (!Array.isArray(rows)) return [];

  return rows.slice(0, limit).map((v) => ({
    publicKey: String(v.public_key ?? ""),
    fee: Number(v.fee ?? 0),
    networkShare: Number(v.network_share ?? 0),
    totalStakeCspr: Number(BigInt(String(v.total_stake ?? "0"))) / 1e9,
    delegatorsNumber: Number(v.delegators_number ?? 0),
  }));
}

export interface RatesSummary {
  count: number;
  symbols: string[];
}

export async function fetchRatesSummary(): Promise<RatesSummary | null> {
  const json = await cloudGet<{ data?: unknown }>("/rates");
  const rates = json?.data ?? json;
  if (!Array.isArray(rates)) return null;

  const symbols = rates
    .slice(0, 15)
    .map((r) => {
      if (!r || typeof r !== "object") return null;
      const row = r as Record<string, unknown>;
      return (
        (typeof row.symbol === "string" && row.symbol) ||
        (typeof row.name === "string" && row.name) ||
        null
      );
    })
    .filter((s): s is string => Boolean(s));

  return { count: rates.length, symbols };
}
