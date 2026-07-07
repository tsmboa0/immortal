import { KeyAlgorithm, PrivateKey } from "casper-js-sdk";
import { normalizeCasperPublicKey } from "./casper-keys";

export function generateAgentKeyPair(): {
  publicKeyHex: string;
  secretKeyPem: string;
} {
  const privateKey = PrivateKey.generate(KeyAlgorithm.ED25519);
  const publicKeyHex = normalizeCasperPublicKey(privateKey.publicKey.toHex());
  return { publicKeyHex, secretKeyPem: privateKey.toPem() };
}
