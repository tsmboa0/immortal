import { decryptSecret } from "@immortal/shared";

export function decryptAgentSecretKey(encryptedBase64: string): string {
  return decryptSecret(encryptedBase64);
}
