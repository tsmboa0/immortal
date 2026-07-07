import { promises as fs } from "fs";
import path from "path";
import {
  Args,
  CLValue,
  Key,
  PublicKey,
  SessionBuilder,
  type Transaction,
} from "casper-js-sdk";
import { getNetworkConfig } from "@make-software/cspr-trade-mcp-sdk";
import { humanCsprToMotes } from "./casper-deploy-build";
import { resolveCsprTradeNetwork } from "./cspr-trade-sdk";

const DEFAULT_WRAP_GAS_MOTES = 30_000_000_000;

function resolveX402WcsprPackageHash(): string {
  return (
    process.env.X402_ASSET_PACKAGE ??
    "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e"
  ).replace(/^hash-/, "");
}

async function loadPreDepositWasm(): Promise<Uint8Array> {
  const candidates = [
    process.env.WCSPR_PRE_DEPOSIT_WASM,
    path.join(process.cwd(), "scripts/assets/pre_deposit.wasm"),
    process.env.IMMORTAL_REPO_ROOT
      ? path.join(process.env.IMMORTAL_REPO_ROOT, "scripts/assets/pre_deposit.wasm")
      : undefined,
  ].filter(Boolean) as string[];

  for (const candidate of candidates) {
    try {
      const buffer = await fs.readFile(candidate);
      if (buffer.byteLength > 0) return new Uint8Array(buffer);
    } catch {
      /* try next path */
    }
  }

  throw new Error(
    "pre_deposit.wasm not found — run from repo root or set WCSPR_PRE_DEPOSIT_WASM",
  );
}

export async function buildX402WcsprWrapDeploy(params: {
  publicKeyHex: string;
  amountCspr: string;
  paymentMotes?: number;
}): Promise<string> {
  const network = getNetworkConfig(resolveCsprTradeNetwork());
  const wasm = await loadPreDepositWasm();
  const motes = humanCsprToMotes(params.amountCspr).toString();
  const wcsprPackageHash = resolveX402WcsprPackageHash();

  const args = Args.fromMap({
    cspr_amount: CLValue.newCLUInt512(motes),
    wcspr_contract_hash_key: CLValue.newCLKey(
      Key.newKey(`hash-${wcsprPackageHash}`),
    ),
  });

  const tx: Transaction = new SessionBuilder()
    .from(PublicKey.fromHex(params.publicKeyHex))
    .wasm(wasm)
    .installOrUpgrade()
    .runtimeArgs(args)
    .chainName(network.chainName)
    .payment(params.paymentMotes ?? DEFAULT_WRAP_GAS_MOTES)
    .ttl(network.ttl)
    .build();

  return JSON.stringify(tx.toJSON());
}
