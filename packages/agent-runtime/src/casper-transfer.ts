import {
  KeyAlgorithm,
  PrivateKey,
  makeCsprTransferDeploy,
} from "casper-js-sdk";
import { getRpcClient } from "./casper-rpc";

const DEFAULT_CHAIN = "casper-test";
const DEFAULT_PAYMENT_MOTES = "2500000000";

export function parseDeployHash(output: string): string | undefined {
  const patterns = [
    /deploy hash(?:\s+is)?[:\s]+([a-f0-9]{64,128})/i,
    /"deploy_hash"\s*:\s*"([a-f0-9]+)"/i,
    /transaction hash(?:\s+is)?[:\s]+([a-f0-9]{64,128})/i,
  ];
  for (const pattern of patterns) {
    const match = output.match(pattern);
    if (match?.[1]) return match[1];
  }
  return undefined;
}

export async function transferMotes(params: {
  secretKeyPem: string;
  targetPublicKey: string;
  amountMotes: bigint;
  transferId: number;
}): Promise<{ txHash?: string; stdout: string }> {
  if (params.amountMotes <= BigInt(0)) {
    throw new Error("Transfer amount must be positive");
  }

  const chain = process.env.CASPER_CHAIN ?? DEFAULT_CHAIN;
  const paymentAmount =
    process.env.CASPER_TRANSFER_PAYMENT_MOTES ?? DEFAULT_PAYMENT_MOTES;

  const privateKey = PrivateKey.fromPem(
    params.secretKeyPem,
    KeyAlgorithm.ED25519,
  );

  const deploy = makeCsprTransferDeploy({
    senderPublicKeyHex: privateKey.publicKey.toHex(),
    recipientPublicKeyHex: params.targetPublicKey,
    transferAmount: params.amountMotes.toString(),
    chainName: chain,
    paymentAmount,
    memo: String(params.transferId),
  });

  deploy.sign(privateKey);

  const result = await getRpcClient().putDeploy(deploy);
  const txHash = result.deployHash.toHex();
  return { txHash, stdout: `Deploy hash: ${txHash}` };
}
