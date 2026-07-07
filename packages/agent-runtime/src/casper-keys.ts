const ED25519_TAG = "01";
const SECP256K1_TAG = "02";

export function normalizeCasperPublicKey(key: string): string {
  const k = key.trim().toLowerCase();
  if (
    (k.startsWith(ED25519_TAG) && k.length === 66) ||
    (k.startsWith(SECP256K1_TAG) && k.length === 68)
  ) {
    return k;
  }
  if (k.length === 64 && /^[0-9a-f]+$/.test(k)) {
    return `${ED25519_TAG}${k}`;
  }
  return k;
}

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
  }

  if (root.balance != null) return BigInt(String(root.balance));
  return BigInt(0);
}
