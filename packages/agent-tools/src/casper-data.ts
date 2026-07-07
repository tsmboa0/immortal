const CSPR_CLOUD = "https://api.testnet.cspr.cloud";

export function normalizeCasperPublicKey(key: string): string {
  const k = key.trim().toLowerCase();
  if (
    (k.startsWith("01") && k.length === 66) ||
    (k.startsWith("02") && k.length === 68)
  ) {
    return k;
  }
  if (k.length === 64 && /^[0-9a-f]+$/.test(k)) {
    return `01${k}`;
  }
  return k;
}

function parseBalanceMotes(json: unknown): bigint {
  if (!json || typeof json !== "object") return BigInt(0);
  const root = json as Record<string, unknown>;
  const data = root.data;
  if (typeof data === "number" || typeof data === "string")
    return BigInt(data);
  if (data && typeof data === "object") {
    const account = data as Record<string, unknown>;
    if (account.balance != null) return BigInt(String(account.balance));
  }
  if (root.balance != null) return BigInt(String(root.balance));
  return BigInt(0);
}

export async function getWalletBalance(publicKey: string) {
  const apiKey = process.env.CASPER_CLOUD_API_KEY;
  if (!apiKey) {
    return { error: "CASPER_CLOUD_API_KEY not configured on worker" };
  }

  const normalized = normalizeCasperPublicKey(publicKey);
  const res = await fetch(`${CSPR_CLOUD}/accounts/${normalized}/balance`, {
    headers: { authorization: apiKey },
  });

  if (!res.ok) {
    return { error: `Balance fetch failed (${res.status})`, publicKey: normalized };
  }

  const json = await res.json();
  const motes = parseBalanceMotes(json);
  const cspr = Number(motes) / 1e9;
  return {
    publicKey: normalized,
    balanceMotes: motes.toString(),
    balanceCspr: cspr,
  };
}

export async function getCsprRates() {
  const apiKey = process.env.CASPER_CLOUD_API_KEY;
  if (!apiKey) {
    return { error: "CASPER_CLOUD_API_KEY not configured on worker" };
  }

  const res = await fetch(`${CSPR_CLOUD}/rates`, {
    headers: { authorization: apiKey },
  });

  if (!res.ok) {
    return { error: `Rates fetch failed (${res.status})` };
  }

  const data = await res.json();
  const rates = (data as { data?: unknown }).data ?? data;
  const list = Array.isArray(rates) ? rates : [];
  return {
    count: list.length,
    rates: list.slice(0, 20),
  };
}
