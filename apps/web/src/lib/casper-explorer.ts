/** Client-safe explorer helpers — do not import @immortal/agent-tools here. */

const TX_HASH_RE = /\b([a-f0-9]{64})\b/i;

export function getCasperExplorerTxUrl(txHash: string): string {
  const hash = txHash.replace(/^hash-/i, "").toLowerCase();
  return `https://testnet.cspr.live/transaction/${hash}`;
}

export function extractTxHash(value: unknown): string | undefined {
  if (value == null) return undefined;

  if (typeof value === "string") {
    const direct = value.match(TX_HASH_RE);
    if (direct?.[1]) return direct[1].toLowerCase();
    try {
      return extractTxHash(JSON.parse(value));
    } catch {
      return undefined;
    }
  }

  if (typeof value !== "object") return undefined;

  const obj = value as Record<string, unknown>;
  const keys = [
    "transaction_hash",
    "transactionHash",
    "deploy_hash",
    "deployHash",
    "hash",
    "tx_hash",
    "txHash",
  ];

  for (const key of keys) {
    const v = obj[key];
    if (typeof v === "string" && TX_HASH_RE.test(v)) {
      return v.replace(/^hash-/i, "").match(TX_HASH_RE)![1]!.toLowerCase();
    }
  }

  for (const v of Object.values(obj)) {
    const nested = extractTxHash(v);
    if (nested) return nested;
  }

  return undefined;
}
