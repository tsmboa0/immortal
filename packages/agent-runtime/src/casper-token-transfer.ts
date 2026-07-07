import {
  Args,
  CLValue,
  ContractCallBuilder,
  KeyAlgorithm,
  PrivateKey,
  PublicKey,
} from "casper-js-sdk";
import { getRpcClient } from "./casper-rpc";

const DEFAULT_CHAIN = "casper-test";
const DEFAULT_PAYMENT_MOTES = "2500000000";

export async function transferTokenAmount(params: {
  secretKeyPem: string;
  targetPublicKey: string;
  contractPackageHash: string;
  amountRaw: bigint;
}): Promise<{ txHash: string }> {
  if (params.amountRaw <= BigInt(0)) {
    throw new Error("Transfer amount must be positive");
  }

  const chain = process.env.CASPER_CHAIN ?? DEFAULT_CHAIN;
  const paymentAmount = Number(
    process.env.CASPER_TRANSFER_PAYMENT_MOTES ?? DEFAULT_PAYMENT_MOTES,
  );
  const packageHash = params.contractPackageHash.replace(/^hash-/, "");

  const privateKey = PrivateKey.fromPem(
    params.secretKeyPem,
    KeyAlgorithm.ED25519,
  );
  const recipient = PublicKey.fromHex(params.targetPublicKey);

  const args = Args.fromMap({
    recipient: CLValue.newCLPublicKey(recipient),
    amount: CLValue.newCLUInt512(params.amountRaw.toString()),
  });

  const tx = new ContractCallBuilder()
    .from(privateKey.publicKey)
    .byPackageHash(packageHash)
    .entryPoint("transfer")
    .runtimeArgs(args)
    .chainName(chain)
    .payment(paymentAmount)
    .buildFor1_5();

  tx.sign(privateKey);

  const result = await getRpcClient().putTransaction(tx);
  return { txHash: result.transactionHash.toHex() };
}

export function parseHumanTokenAmount(amount: string, decimals: number): bigint {
  const normalized = amount.replace(/,/g, "").trim();
  if (!normalized || !/^\d*\.?\d+$/.test(normalized)) {
    throw new Error("Invalid token amount");
  }

  const [wholePart = "0", fracPart = ""] = normalized.split(".");
  const frac = fracPart.padEnd(decimals, "0").slice(0, decimals);
  const scale = BigInt(10 ** decimals);
  return BigInt(wholePart || "0") * scale + BigInt(frac || "0");
}
