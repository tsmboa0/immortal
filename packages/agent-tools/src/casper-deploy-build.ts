import {
  Args,
  ContractCallBuilder,
  PublicKey,
  Transaction,
} from "casper-js-sdk";

export const CSPR_MOTES = 1_000_000_000n;

export function getChainName(): string {
  return process.env.CASPER_CHAIN ?? "casper-test";
}

export function getContractPaymentMotes(): number {
  return Number(process.env.CASPER_CONTRACT_PAYMENT_MOTES ?? 5000000000);
}

export function getGuruGasPaymentMotes(): number {
  return Number(process.env.CSPR_GURU_GAS_MOTES ?? 10000000000);
}

export function normalizePackageHash(hash: string): string {
  return hash.replace(/^hash-/, "").toLowerCase();
}

export function hexToBytes(hex: string): Uint8Array {
  const cleaned = normalizePackageHash(hex);
  const bytes = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function humanCsprToMotes(amount: string | number): bigint {
  const normalized = String(amount).replace(/,/g, "").trim();
  if (!normalized || !/^\d*\.?\d+$/.test(normalized)) {
    throw new Error(`Invalid CSPR amount: ${amount}`);
  }
  const [whole = "0", frac = ""] = normalized.split(".");
  const fracPadded = frac.padEnd(9, "0").slice(0, 9);
  return BigInt(whole || "0") * CSPR_MOTES + BigInt(fracPadded || "0");
}

export function motesToHumanCspr(motes: bigint): string {
  const whole = motes / CSPR_MOTES;
  const rem = motes % CSPR_MOTES;
  if (rem === BigInt(0)) return whole.toString();
  return `${whole}.${rem.toString().padStart(9, "0").replace(/0+$/, "")}`;
}

export function buildUnsignedTransactionJson(tx: Transaction): string {
  return JSON.stringify({ transaction: { Version1: tx.toJSON() } });
}

/** CSPR.click / Casper Wallet expect native Transaction V1 JSON from `.build()`. */
export function buildWalletTransactionJson(tx: Transaction): string {
  return JSON.stringify(tx.toJSON());
}

export function buildPackageContractCall(params: {
  publicKeyHex: string;
  packageHash: string;
  entryPoint: string;
  args: Args;
  paymentMotes?: number;
  forWallet?: boolean;
}): string {
  const builder = new ContractCallBuilder()
    .from(PublicKey.fromHex(params.publicKeyHex))
    .byPackageHash(normalizePackageHash(params.packageHash))
    .entryPoint(params.entryPoint)
    .runtimeArgs(params.args)
    .chainName(getChainName())
    .payment(params.paymentMotes ?? getContractPaymentMotes());

  const tx = params.forWallet ? builder.build() : builder.buildFor1_5();
  return params.forWallet
    ? buildWalletTransactionJson(tx)
    : buildUnsignedTransactionJson(tx);
}
