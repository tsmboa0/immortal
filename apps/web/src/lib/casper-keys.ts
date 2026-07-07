/** Casper Ed25519 public key tag (66 hex chars total). */
export const CASPER_ED25519_TAG = "01";

/** Casper Secp256k1 public key tag (68 hex chars total). */
export const CASPER_SECP256K1_TAG = "02";

/**
 * Normalize a stored public key to Casper hex (algorithm tag + key bytes).
 * Legacy agents may have raw 32-byte Ed25519 hex without the `01` prefix.
 */
export function normalizeCasperPublicKey(key: string): string {
  const k = key.trim().toLowerCase();
  if (
    (k.startsWith(CASPER_ED25519_TAG) && k.length === 66) ||
    (k.startsWith(CASPER_SECP256K1_TAG) && k.length === 68)
  ) {
    return k;
  }
  if (k.length === 64 && /^[0-9a-f]+$/.test(k)) {
    return `${CASPER_ED25519_TAG}${k}`;
  }
  return k;
}

export function isLegacyRawPublicKey(key: string): boolean {
  const k = key.trim().toLowerCase();
  return k.length === 64 && /^[0-9a-f]+$/.test(k);
}
