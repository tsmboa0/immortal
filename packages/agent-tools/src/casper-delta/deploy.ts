import { Args, CLValue, Key } from "casper-js-sdk";
import {
  buildPackageContractCall,
  humanCsprToMotes,
} from "../casper-deploy-build";
import { resolveDeltaConfig, wcsprHumanToRaw } from "./config";

function marketSpenderKey(config: ReturnType<typeof resolveDeltaConfig>): CLValue {
  return CLValue.newCLKey(Key.newKey(`hash-${config.marketPackageHash}`));
}

export function buildDeltaWcsprApproveDeploy(params: {
  publicKeyHex: string;
  amountWcspr: string;
}): string {
  const config = resolveDeltaConfig();
  const amountRaw = wcsprHumanToRaw(params.amountWcspr);
  const args = Args.fromMap({
    spender: marketSpenderKey(config),
    amount: CLValue.newCLUInt512(amountRaw),
  });

  return buildPackageContractCall({
    publicKeyHex: params.publicKeyHex,
    packageHash: config.wcsprPackageHash,
    entryPoint: "approve",
    args,
    paymentMotes: config.defaultGasMotes,
  });
}

export function buildDeltaDepositLongDeploy(params: {
  publicKeyHex: string;
  amountWcspr: string;
}): string {
  const config = resolveDeltaConfig();
  const args = Args.fromMap({
    wcspr_amount: CLValue.newCLUInt512(wcsprHumanToRaw(params.amountWcspr)),
  });

  return buildPackageContractCall({
    publicKeyHex: params.publicKeyHex,
    packageHash: config.marketPackageHash,
    entryPoint: "deposit_long",
    args,
    paymentMotes: config.defaultGasMotes,
  });
}

export function buildDeltaDepositShortDeploy(params: {
  publicKeyHex: string;
  amountWcspr: string;
}): string {
  const config = resolveDeltaConfig();
  const args = Args.fromMap({
    wcspr_amount: CLValue.newCLUInt512(wcsprHumanToRaw(params.amountWcspr)),
  });

  return buildPackageContractCall({
    publicKeyHex: params.publicKeyHex,
    packageHash: config.marketPackageHash,
    entryPoint: "deposit_short",
    args,
    paymentMotes: config.defaultGasMotes,
  });
}

export function buildDeltaWithdrawLongDeploy(params: {
  publicKeyHex: string;
  longTokenAmount: string;
}): string {
  const config = resolveDeltaConfig();
  const args = Args.fromMap({
    long_token_amount: CLValue.newCLUInt512(wcsprHumanToRaw(params.longTokenAmount)),
  });

  return buildPackageContractCall({
    publicKeyHex: params.publicKeyHex,
    packageHash: config.marketPackageHash,
    entryPoint: "withdraw_long",
    args,
    paymentMotes: config.defaultGasMotes,
  });
}

export function buildDeltaWithdrawShortDeploy(params: {
  publicKeyHex: string;
  shortTokenAmount: string;
}): string {
  const config = resolveDeltaConfig();
  const args = Args.fromMap({
    short_token_amount: CLValue.newCLUInt512(
      wcsprHumanToRaw(params.shortTokenAmount),
    ),
  });

  return buildPackageContractCall({
    publicKeyHex: params.publicKeyHex,
    packageHash: config.marketPackageHash,
    entryPoint: "withdraw_short",
    args,
    paymentMotes: config.defaultGasMotes,
  });
}

/** Wrap native CSPR into WCSPR via deposit entry point. */
export function buildDeltaWcsprWrapDeploy(params: {
  publicKeyHex: string;
  amountCspr: string;
}): string {
  const config = resolveDeltaConfig();
  const motes = humanCsprToMotes(params.amountCspr).toString();
  const args = Args.fromMap({
    amount: CLValue.newCLUInt512(motes),
  });

  return buildPackageContractCall({
    publicKeyHex: params.publicKeyHex,
    packageHash: config.wcsprPackageHash,
    entryPoint: "deposit",
    args,
    paymentMotes: config.defaultGasMotes,
  });
}

export function buildDeltaWcsprFaucetDeploy(params: {
  publicKeyHex: string;
}): string {
  const config = resolveDeltaConfig();
  return buildPackageContractCall({
    publicKeyHex: params.publicKeyHex,
    packageHash: config.wcsprPackageHash,
    entryPoint: "faucet",
    args: Args.fromMap({}),
    paymentMotes: config.defaultGasMotes,
  });
}

export async function fetchDeltaPriceHistory(limit = 24): Promise<unknown> {
  const base =
    process.env.CASPER_DELTA_API_URL ?? "https://casper-delta.kubaplas.pl";
  try {
    const res = await fetch(`${base}/api/history?limit=${limit}`);
    if (!res.ok) return { error: `Delta API ${res.status}` };
    return res.json();
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
