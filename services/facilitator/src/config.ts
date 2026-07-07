import type { Network } from "@x402/core/types";

export type KeyAlgorithm = "ed25519" | "secp256k1";

export const DefaultAlgorithm: KeyAlgorithm = "ed25519";

export interface NetworkKey {
  pem: string;
  algorithm: KeyAlgorithm;
  rpcUrl: string;
}

export interface FacilitatorEnv {
  logLevel: string;
  port: number;
  networks: Network[];
  transactionPaymentMotes: number;
  keys: Record<string, NetworkKey>;
}

export function networkEnvSuffix(network: string): string {
  return network.toUpperCase().replace(/[:\-]/g, "_");
}

export function normalizePEM(pem: string): string {
  return pem.replace(/\\n/g, "\n").replace(/\r/g, "");
}

function envVar(key: string): string | undefined {
  return process.env[key];
}

export function parseFacilitatorEnv(): FacilitatorEnv {
  const portRaw = process.env.PORT || process.env.FACILITATOR_PORT || "4022";
  const port = parseInt(portRaw, 10);
  if (Number.isNaN(port) || port <= 0 || port > 65535) {
    throw new Error(`PORT must be a valid port number, got ${portRaw}`);
  }

  const networksRaw = process.env.CASPER_NETWORKS || "casper:casper-test";
  const networks = networksRaw
    .split(",")
    .map((n) => n.trim())
    .filter((n) => n.length > 0) as Network[];

  if (networks.length === 0) {
    throw new Error("CASPER_NETWORKS must list at least one network");
  }

  const transactionPaymentMotesRaw =
    process.env.TRANSACTION_PAYMENT_MOTES || "7000000000";
  const transactionPaymentMotes = parseInt(transactionPaymentMotesRaw, 10);
  if (Number.isNaN(transactionPaymentMotes) || transactionPaymentMotes <= 0) {
    throw new Error(
      `TRANSACTION_PAYMENT_MOTES must be a positive integer, got ${transactionPaymentMotesRaw}`,
    );
  }

  const keys: Record<string, NetworkKey> = {};
  const missing: string[] = [];

  for (const net of networks) {
    const suffix = networkEnvSuffix(net);
    const pemRaw =
      envVar(`SECRET_KEY_PEM_${suffix}`) ?? envVar("X402_FACILITATOR_SECRET_KEY_PEM");
    const rpcUrl =
      envVar(`RPCURL_${suffix}`) ??
      process.env.CASPER_NODE ??
      "https://node.testnet.casper.network/rpc";

    if (!pemRaw) {
      missing.push(net);
      continue;
    }

    const algoRaw = (
      envVar(`SECRET_KEY_ALGO_${suffix}`) ??
      envVar("X402_FACILITATOR_KEY_ALGO") ??
      DefaultAlgorithm
    ).toLowerCase();
    if (algoRaw !== "ed25519" && algoRaw !== "secp256k1") {
      throw new Error(
        `SECRET_KEY_ALGO_${suffix} must be 'ed25519' or 'secp256k1', got '${algoRaw}'`,
      );
    }

    keys[net] = {
      pem: normalizePEM(pemRaw),
      algorithm: algoRaw as KeyAlgorithm,
      rpcUrl,
    };
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing facilitator signing key for ${missing.join(", ")}. Set SECRET_KEY_PEM_CASPER_CASPER_TEST or X402_FACILITATOR_SECRET_KEY_PEM.`,
    );
  }

  return {
    logLevel: process.env.LOG_LEVEL || "info",
    port,
    networks,
    transactionPaymentMotes,
    keys,
  };
}
