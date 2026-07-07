import { PublicKey } from "casper-js-sdk";

export const GURU_TESTNET = {
  marketPackageHash:
    "2180d38dbc4e3f73607612cc4b777688a2ab5f61bd62a79167c4cbef9ed6abea",
  apiUrl: "https://api.testnet.cspr.guru",
  wsUrl: "wss://api.testnet.cspr.guru",
  chainName: "casper-test",
  feeRate: 0.0025,
  defaultGasMotes: 10_000_000_000,
  /** Soft max bet per autonomous action (CSPR). */
  maxBetCspr: 2,
} as const;

export function resolveGuruConfig() {
  return {
    marketPackageHash:
      process.env.CSPR_GURU_PACKAGE_HASH ?? GURU_TESTNET.marketPackageHash,
    apiUrl: process.env.CSPR_GURU_API_URL ?? GURU_TESTNET.apiUrl,
    feeRate: GURU_TESTNET.feeRate,
    defaultGasMotes: GURU_TESTNET.defaultGasMotes,
    maxBetCspr: Number(process.env.CSPR_GURU_MAX_BET_CSPR ?? GURU_TESTNET.maxBetCspr),
  };
}

export interface GuruMarket {
  marketId: number;
  id?: number;
  title: string;
  description?: string;
  status?: number;
  predictionCount?: number;
  totalVolume?: string;
  outcomeVolumes?: string[];
  odds?: string[];
  outcomeNames?: string[];
  resolutionTime?: number;
  categories?: Array<{ id: number; name: string }>;
}

export interface GuruMarketsResponse {
  data: GuruMarket[];
  item_count?: number;
  page_count?: number;
}

export async function guruFetch<T>(path: string): Promise<T> {
  const { apiUrl } = resolveGuruConfig();
  const res = await fetch(`${apiUrl}${path}`);
  if (!res.ok) {
    throw new Error(`CSPR.guru API ${res.status} for ${path}`);
  }
  return res.json() as Promise<T>;
}

export async function listActiveMarkets(params?: {
  pageSize?: number;
  currentPage?: number;
  categoryId?: number;
  q?: string;
}): Promise<GuruMarketsResponse> {
  const query = new URLSearchParams();
  query.set("pageSize", String(params?.pageSize ?? 5));
  query.set("currentPage", String(params?.currentPage ?? 1));
  if (params?.categoryId != null) {
    query.set("categoryId", String(params.categoryId));
  }
  if (params?.q) query.set("q", params.q);
  return guruFetch(`/markets/active?${query.toString()}`);
}

export async function getMarket(marketId: number): Promise<GuruMarket> {
  return guruFetch(`/market/${marketId}`);
}

export async function getMarketPredictions(
  marketId: number,
  pageSize = 5,
): Promise<unknown> {
  return guruFetch(
    `/market/${marketId}/predictions?pageSize=${pageSize}&currentPage=1`,
  );
}

export function publicKeyToAccountHashHex(publicKeyHex: string): string {
  const accountHash = PublicKey.fromHex(publicKeyHex).accountHash();
  return accountHash.toHex();
}

export async function getUserMyMarkets(
  publicKeyHex: string,
  status = "0,1,2",
): Promise<unknown> {
  const accountHash = publicKeyToAccountHashHex(publicKeyHex);
  return guruFetch(
    `/user/${accountHash}/my-markets?status=${encodeURIComponent(status)}`,
  );
}

export function quoteParimutuelPayout(params: {
  betCspr: number;
  outcomeIndex: number;
  outcomeVolumesMotes: string[];
}): {
  netBetCspr: number;
  potentialPayoutCspr: number;
  impliedOdds: number;
} {
  const feeRate = resolveGuruConfig().feeRate;
  const netBet = params.betCspr * (1 - feeRate);
  const volumes = params.outcomeVolumesMotes.map((v) => Number(v) / 1e9);
  const thisSide = volumes[params.outcomeIndex] ?? 0;
  const otherSide = volumes.reduce((a, b, i) => (i === params.outcomeIndex ? a : a + b), 0);
  const potential =
    netBet + (otherSide * netBet) / Math.max(thisSide + netBet, 0.000001);
  const total = volumes.reduce((a, b) => a + b, 0);
  const impliedOdds =
    total > 0 ? (volumes[params.outcomeIndex] ?? 0) / total : 0;

  return {
    netBetCspr: Math.round(netBet * 10000) / 10000,
    potentialPayoutCspr: Math.round(potential * 100) / 100,
    impliedOdds: Math.round(impliedOdds * 1000) / 1000,
  };
}

let cachedProxyWasm: Uint8Array | null = null;

export async function fetchGuruProxyWasm(): Promise<Uint8Array> {
  if (cachedProxyWasm) return cachedProxyWasm;
  const { apiUrl } = resolveGuruConfig();
  const res = await fetch(`${apiUrl}/proxy-wasm`);
  if (!res.ok) {
    throw new Error(`Failed to fetch CSPR.guru proxy WASM (${res.status})`);
  }
  const buf = await res.arrayBuffer();
  cachedProxyWasm = new Uint8Array(buf);
  return cachedProxyWasm;
}

export function clearGuruProxyWasmCache(): void {
  cachedProxyWasm = null;
}
