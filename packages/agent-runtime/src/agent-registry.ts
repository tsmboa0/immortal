import { Args, CLValue } from "casper-js-sdk";
import { getRpcClient } from "./casper-rpc";
import {
  buildPackageContractCall,
  getContractPaymentMotes,
  normalizePackageHash,
} from "@immortal/agent-tools/casper-deploy-build";

const CSPR_CLOUD = "https://api.testnet.cspr.cloud";

export function getRegistryPackageHash(): string {
  const hash = process.env.AGENT_REGISTRY_PACKAGE_HASH?.trim();
  if (!hash) {
    throw new Error(
      "AGENT_REGISTRY_PACKAGE_HASH not set — run scripts/deploy-agent-registry.ts",
    );
  }
  return normalizePackageHash(hash);
}

export function buildAgentRegistryRegisterDeploy(params: {
  creatorPublicKey: string;
  metadataUri: string;
  paymentMotes?: number;
}): string {
  const args = Args.fromMap({
    metadata_uri: CLValue.newCLString(params.metadataUri),
  });

  return buildPackageContractCall({
    publicKeyHex: params.creatorPublicKey,
    packageHash: getRegistryPackageHash(),
    entryPoint: "register",
    args,
    paymentMotes: params.paymentMotes ?? getContractPaymentMotes(),
    forWallet: true,
  });
}

function parseDeployExecutionResult(
  executionResult: unknown,
): { success: boolean; errorMessage?: string } {
  if (!executionResult || typeof executionResult !== "object") {
    return { success: false };
  }

  const record = executionResult as Record<string, unknown>;
  if ("errorMessage" in record && record.errorMessage) {
    return {
      success: false,
      errorMessage: String(record.errorMessage),
    };
  }

  const version = record.Version2 ?? record.Version1;
  if (version && typeof version === "object") {
    const v = version as Record<string, unknown>;
    const errorMessage =
      (typeof v.error_message === "string" && v.error_message) ||
      (typeof v.errorMessage === "string" && v.errorMessage) ||
      undefined;
    if (errorMessage) {
      return { success: false, errorMessage };
    }
    return { success: true };
  }

  return { success: true };
}

function isPendingTxLookupError(message: string): boolean {
  return (
    message.includes("not found") ||
    message.includes("NotFound") ||
    message.includes("No such deploy") ||
    message.includes("No such transaction")
  );
}

export async function waitForTransactionSuccess(
  txHash: string,
  maxAttempts = 45,
): Promise<void> {
  const client = getRpcClient();
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const txInfo = await client.getTransactionByTransactionHash(txHash);
      const executionResult = txInfo.executionInfo?.executionResult;
      if (executionResult) {
        const parsed = parseDeployExecutionResult(executionResult);
        if (parsed.errorMessage) {
          throw new Error(parsed.errorMessage);
        }
        return;
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!isPendingTxLookupError(msg)) {
        try {
          const deployInfo = await client.getDeploy(txHash);
          const executionResult = deployInfo.executionInfo?.executionResult;
          if (executionResult) {
            const parsed = parseDeployExecutionResult(executionResult);
            if (parsed.errorMessage) {
              throw new Error(parsed.errorMessage);
            }
            return;
          }
        } catch (deployErr) {
          const deployMsg =
            deployErr instanceof Error ? deployErr.message : String(deployErr);
          if (!isPendingTxLookupError(deployMsg)) {
            throw deployErr;
          }
        }
      }
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`Timed out waiting for transaction ${txHash}`);
}

function parsePackageHashFromDeployEffects(raw: string): string | null {
  const contractPackage = raw.match(
    /"ContractPackage"\s*:\s*\{[^}]*"hash"\s*:\s*"([0-9a-f]{64})"/i,
  );
  if (contractPackage) return contractPackage[1]!.toLowerCase();

  const hashKey = raw.match(/"key"\s*:\s*"hash-([0-9a-f]{64})"/i);
  if (hashKey) return hashKey[1]!.toLowerCase();

  const generic = raw.match(/"hash"\s*:\s*"([0-9a-f]{64})"/i);
  return generic ? generic[1]!.toLowerCase() : null;
}

export async function fetchPackageHashFromInstallTx(
  txHash: string,
): Promise<string> {
  const client = getRpcClient();
  const deployInfo = await client.getDeploy(txHash);
  const parsed = parseDeployExecutionResult(
    deployInfo.executionInfo?.executionResult,
  );
  if (parsed.errorMessage) {
    throw new Error(parsed.errorMessage);
  }

  const fromDeploy = parsePackageHashFromDeployEffects(
    JSON.stringify(deployInfo),
  );
  if (fromDeploy) return fromDeploy;

  const apiKey = process.env.CASPER_CLOUD_API_KEY;
  const res = await fetch(`${CSPR_CLOUD}/deploys/${txHash}`, {
    headers: apiKey ? { authorization: apiKey } : {},
  });
  if (res.ok) {
    const fromCloud = parsePackageHashFromDeployEffects(await res.text());
    if (fromCloud) return fromCloud;
  }

  throw new Error(`Could not parse package hash from install tx ${txHash}`);
}

function parseU256FromClValue(raw: unknown): string | null {
  if (raw == null) return null;
  if (typeof raw === "string" && /^\d+$/.test(raw)) return raw;
  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.ui256 === "string") return obj.ui256.replace(/^U256\(|\)$/g, "");
    if (typeof obj.u256 === "string") return obj.u256;
  }
  return null;
}

function collectEffectBytesHex(raw: string): string[] {
  const matches = raw.match(/"bytes"\s*:\s*"([0-9a-f]+)"/gi) ?? [];
  return matches.map((match) => {
    const hex = match.match(/"([0-9a-f]+)"\s*$/i)?.[1];
    return hex ?? "";
  }).filter(Boolean);
}

/** Odra mapping writes encode the U256 agent id at bytes 4..8 for short effects. */
function parseOdraAgentIdFromEffectBytes(bytesHex?: string): string | null {
  if (!bytesHex) return null;
  const bytes = Buffer.from(bytesHex, "hex");
  if (bytes.length < 8 || bytes.length > 160 || bytes[0] !== 0x05) {
    return null;
  }

  const id = bytes.readUInt32LE(4);
  if (!Number.isSafeInteger(id) || id <= 0 || id > 1_000_000) {
    return null;
  }

  return String(id);
}

function parseAgentIdFromTransactionInfo(
  info: unknown,
  metadataUri?: string,
): string | null {
  const raw = JSON.stringify(info);
  if (metadataUri && !raw.includes(metadataUri)) {
    return null;
  }

  for (const bytesHex of collectEffectBytesHex(raw)) {
    const id = parseOdraAgentIdFromEffectBytes(bytesHex);
    if (id) return id;
  }

  return null;
}

export async function parseRegisterAgentId(
  txHash: string,
  metadataUri?: string,
): Promise<string> {
  const client = getRpcClient();
  try {
    const info = await client.getTransactionByTransactionHash(txHash);
    const fromTx = parseAgentIdFromTransactionInfo(info, metadataUri);
    if (fromTx) return fromTx;

    const raw = JSON.stringify(info);
    const ui256 = raw.match(/"ui256"\s*:\s*"(\d+)"/);
    if (ui256) return ui256[1]!;
  } catch {
    /* fall through */
  }

  const apiKey = process.env.CASPER_CLOUD_API_KEY;
  const res = await fetch(`${CSPR_CLOUD}/deploys/${txHash}`, {
    headers: apiKey ? { authorization: apiKey } : {},
  });
  if (res.ok) {
    const data = (await res.json()) as { data?: unknown };
    const raw = JSON.stringify(data);
    const ui256 = raw.match(/"ui256"\s*:\s*"(\d+)"/);
    if (ui256) return ui256[1]!;

    const parsed = parseU256FromClValue(data);
    if (parsed) return parsed;
  }

  try {
    const deployInfo = await client.getDeploy(txHash);
    const fromDeploy = parseAgentIdFromTransactionInfo(deployInfo, metadataUri);
    if (fromDeploy) return fromDeploy;

    const raw = JSON.stringify(deployInfo);
    const ui256 = raw.match(/"ui256"\s*:\s*"(\d+)"/);
    if (ui256) return ui256[1]!;
  } catch {
    /* fall through */
  }

  throw new Error(
    `Could not parse on-chain agent id from register tx ${txHash}`,
  );
}

export function getRegistryExplorerUrl(txHash: string): string {
  return `https://testnet.cspr.live/deploy/${txHash.replace(/^0x/, "")}`;
}
