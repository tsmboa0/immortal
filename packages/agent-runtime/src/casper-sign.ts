import {
  Deploy,
  KeyAlgorithm,
  PrivateKey,
  Transaction,
} from "casper-js-sdk";
import { extractUnsignedDeployFromMcpResult } from "@immortal/agent-tools/casper-tx";
import { getRpcClient } from "./casper-rpc";

const MAINNET_ROUTER_HASH =
  "1dbac65585475fec53e5b1f9110923c8d232921702097e83105b36751d682186";
const TESTNET_ROUTER_HASH =
  "04a11a367e708c52557930c4e9c1301f4465100d1b1b6d0a62b48d3e32402867";

function getChainName(): string {
  return process.env.CASPER_CHAIN ?? "casper-test";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseDeployPayload(unsignedDeployJson: string): unknown {
  const normalized = extractUnsignedDeployFromMcpResult(unsignedDeployJson);
  const parsed: unknown = JSON.parse(normalized);
  if (parsed && typeof parsed === "object") {
    const record = parsed as Record<string, unknown>;
    if (record.deploy) return record.deploy;
    if (record.unsigned_deploy) return record.unsigned_deploy;
    if (record.transaction) {
      const tx = record.transaction as Record<string, unknown>;
      if (tx.Version1) return tx.Version1;
      return record.transaction;
    }
  }
  return parsed;
}

/** Reject mainnet contract targets when configured for testnet. */
export function assertTransactionNetwork(unsignedDeployJson: string): void {
  const chain = getChainName();
  const raw = extractUnsignedDeployFromMcpResult(unsignedDeployJson);

  if (!raw.includes(chain)) {
    throw new Error(
      `Transaction chain mismatch — expected "${chain}" in unsigned deploy`,
    );
  }

  if (chain === "casper-test") {
    if (raw.includes(MAINNET_ROUTER_HASH)) {
      throw new Error(
        "Mainnet CSPR.trade router in transaction — rebuild with testnet SDK (check CASPER_CHAIN=casper-test)",
      );
    }
    if (
      raw.includes("package_hash") &&
      !raw.includes(TESTNET_ROUTER_HASH.slice(0, 8))
    ) {
      const hasRouterCall = raw.includes("swap_exact");
      if (hasRouterCall && !raw.includes(TESTNET_ROUTER_HASH)) {
        throw new Error(
          "Swap transaction does not target the testnet CSPR.trade router",
        );
      }
    }
  }
}

export function prepareTransaction(unsignedDeployJson: string): Transaction {
  assertTransactionNetwork(unsignedDeployJson);
  const payload = parseDeployPayload(unsignedDeployJson);

  try {
    return Transaction.fromJSON(payload);
  } catch {
    const deploy = Deploy.fromJSON(payload);
    return Transaction.fromDeploy(deploy);
  }
}

export function signDeployJson(
  secretKeyPem: string,
  unsignedDeployJson: string,
): string {
  const privateKey = PrivateKey.fromPem(
    secretKeyPem,
    KeyAlgorithm.ED25519,
  );

  const tx = prepareTransaction(unsignedDeployJson);
  tx.sign(privateKey);
  return JSON.stringify(tx.toJSON());
}

async function submitViaRpc(tx: Transaction): Promise<{ txHash: string }> {
  const client = getRpcClient();
  const result = await client.putTransaction(tx);
  return { txHash: result.transactionHash.toHex() };
}

async function waitForExecution(
  txHash: string,
  maxAttempts = 30,
): Promise<{ success: boolean; errorMessage?: string }> {
  const client = getRpcClient();

  for (let i = 0; i < maxAttempts; i++) {
    try {
      const info = await client.getTransactionByTransactionHash(txHash);
      const er = info.executionInfo?.executionResult as
        | { errorMessage?: string }
        | undefined;
      if (er) {
        if (er.errorMessage) {
          return { success: false, errorMessage: er.errorMessage };
        }
        return { success: true };
      }
    } catch {
      /* not indexed yet */
    }
    await sleep(2_000);
  }

  return {
    success: false,
    errorMessage: "Transaction not finalized — check explorer for status",
  };
}

function formatSubmitError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

export async function signAndSubmitDeploy(params: {
  secretKeyPem: string;
  unsignedDeployJson: string;
}): Promise<{ txHash: string; signedDeployJson: string; result: unknown }> {
  const privateKey = PrivateKey.fromPem(
    params.secretKeyPem,
    KeyAlgorithm.ED25519,
  );

  const tx = prepareTransaction(params.unsignedDeployJson);
  tx.sign(privateKey);
  const signedDeployJson = JSON.stringify(tx.toJSON());

  let txHash: string;
  try {
    const rpc = await submitViaRpc(tx);
    txHash = rpc.txHash;
  } catch (rpcError) {
    throw new Error(
      `On-chain submit failed: ${formatSubmitError(rpcError)}`,
    );
  }

  const execution = await waitForExecution(txHash);
  if (!execution.success) {
    throw new Error(
      `Swap executed on-chain but failed: ${execution.errorMessage ?? "unknown error"} (tx ${txHash})`,
    );
  }

  return {
    txHash,
    signedDeployJson,
    result: {
      submittedVia: "rpc",
      txHash,
      execution: "success",
    },
  };
}
