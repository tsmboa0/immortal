import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "crypto";

function encryptionKey(): Buffer {
  const secret =
    process.env.AGENT_KEY_ENCRYPTION_SECRET ??
    "dev-secret-32-chars-minimum!!";
  return createHash("sha256").update(secret).digest();
}

/** AES-256-GCM encrypt for API keys and other reversible secrets. */
export function encryptSecret(plaintext: string): string {
  const key = encryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64");
}

export function decryptSecret(encryptedBase64: string): string {
  const key = encryptionKey();
  const buf = Buffer.from(encryptedBase64, "base64");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const encrypted = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]).toString("utf8");
}

/** Legacy one-way hash from early Models page — not decryptable. */
export function isLegacyHashedApiKey(stored: string): boolean {
  return /^[a-f0-9]{64}$/.test(stored);
}
