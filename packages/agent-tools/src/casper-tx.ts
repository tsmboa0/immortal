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

/** Pull the first balanced `{…}` JSON object from MCP markdown/text output. */
export function extractJsonObjectFromText(text: string): string {
  const markers = [
    "Swap transaction JSON:",
    "Transaction JSON:",
    "unsigned deploy JSON:",
    "Deploy JSON:",
  ];

  let start = -1;
  for (const marker of markers) {
    const idx = text.indexOf(marker);
    if (idx >= 0) {
      start = text.indexOf("{", idx);
      if (start >= 0) break;
    }
  }
  if (start < 0) start = text.indexOf("{");
  if (start < 0) {
    throw new Error(`No JSON object in MCP text: ${text.slice(0, 300)}`);
  }

  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }

  throw new Error("Unbalanced JSON in MCP text");
}

/** Normalize MCP build_* tool output to unsigned deploy/transaction JSON. */
export function extractUnsignedDeployFromMcpResult(result: unknown): string {
  if (typeof result === "string") {
    const trimmed = result.trim();
    if (trimmed.startsWith("{")) return trimmed;
    return extractJsonObjectFromText(trimmed);
  }

  if (!result || typeof result !== "object") {
    throw new Error("build_* returned empty result");
  }

  const obj = result as Record<string, unknown>;
  if (obj.error) {
    throw new Error(String(obj.error));
  }

  if (typeof obj.unsigned_deploy_json === "string") {
    return obj.unsigned_deploy_json;
  }

  if (typeof obj.transactionJson === "string") {
    return obj.transactionJson;
  }

  if (typeof obj.text === "string") {
    return extractJsonObjectFromText(obj.text);
  }

  const candidates = [
    obj.unsigned_deploy,
    obj.deploy_json,
    obj.deploy,
    obj.transaction,
  ];

  for (const c of candidates) {
    if (typeof c === "string" && c.trim().startsWith("{")) return c;
    if (c && typeof c === "object") return JSON.stringify(c);
  }

  if (obj.hash && obj.payload) {
    return JSON.stringify(obj);
  }

  throw new Error(
    `No unsigned deploy in MCP result: ${JSON.stringify(result).slice(0, 400)}`,
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Unsigned deploy JSON strings for router approvals bundled with build_* results. */
export function extractApprovalsFromMcpResult(result: unknown): string[] {
  const root = asRecord(result);
  if (!root) return [];

  const raw =
    root.approvals_required ??
    root.approvalsRequired ??
    root.approval_transactions;

  if (!Array.isArray(raw)) return [];

  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry === "string" && entry.trim().startsWith("{")) {
      out.push(entry);
      continue;
    }
    const obj = asRecord(entry);
    if (!obj) continue;
    if (typeof obj.unsigned_deploy_json === "string") {
      out.push(obj.unsigned_deploy_json);
      continue;
    }
    if (typeof obj.transactionJson === "string") {
      out.push(obj.transactionJson);
    }
  }
  return out;
}
