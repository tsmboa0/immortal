import {
  Args,
  CLTypeString,
  CLTypeUInt8,
  CLValue,
  Key,
  PublicKey,
  SessionBuilder,
} from "casper-js-sdk";
import {
  buildPackageContractCall,
  buildUnsignedTransactionJson,
  getChainName,
  hexToBytes,
  humanCsprToMotes,
} from "../casper-deploy-build";
import { fetchGuruProxyWasm, resolveGuruConfig } from "./config";

function innerPredictArgsBytes(marketId: number, outcomeIndex: number): Uint8Array {
  const inner = Args.fromMap({
    market_id: CLValue.newCLUint64(marketId),
    outcome: CLValue.newCLUint8(outcomeIndex),
  });
  return inner.toBytes();
}

export function buildGuruPredictDeploy(params: {
  publicKeyHex: string;
  marketId: number;
  outcomeIndex: number;
  betCspr: string;
  proxyWasm: Uint8Array;
}): string {
  const config = resolveGuruConfig();
  const betMotes = humanCsprToMotes(params.betCspr).toString();
  const innerBytes = innerPredictArgsBytes(params.marketId, params.outcomeIndex);
  const byteList = Array.from(innerBytes).map((b) => CLValue.newCLUint8(b));

  const args = Args.fromMap({
    entry_point: CLValue.newCLString("predict"),
    contract_package_hash: CLValue.newCLByteArray(
      hexToBytes(config.marketPackageHash),
    ),
    amount: CLValue.newCLUInt512(betMotes),
    attached_value: CLValue.newCLUInt512(betMotes),
    args: CLValue.newCLList(CLTypeUInt8, byteList),
  });

  const tx = new SessionBuilder()
    .from(PublicKey.fromHex(params.publicKeyHex))
    .wasm(params.proxyWasm)
    .installOrUpgrade()
    .runtimeArgs(args)
    .chainName(getChainName())
    .payment(config.defaultGasMotes)
    .buildFor1_5();

  return buildUnsignedTransactionJson(tx);
}

export async function buildGuruPredictDeployAsync(params: {
  publicKeyHex: string;
  marketId: number;
  outcomeIndex: number;
  betCspr: string;
}): Promise<string> {
  const wasm = await fetchGuruProxyWasm();
  return buildGuruPredictDeploy({ ...params, proxyWasm: wasm });
}

export function buildGuruClaimDeploy(params: {
  publicKeyHex: string;
  marketId: number;
}): string {
  const config = resolveGuruConfig();
  const args = Args.fromMap({
    market_id: CLValue.newCLUint64(params.marketId),
  });

  return buildPackageContractCall({
    publicKeyHex: params.publicKeyHex,
    packageHash: config.marketPackageHash,
    entryPoint: "claim_payout",
    args,
    paymentMotes: config.defaultGasMotes,
  });
}

export function buildGuruCreateMarketDeploy(params: {
  publicKeyHex: string;
  title: string;
  description: string;
  outcomeNames: string[];
  resolutionTimeMs: number;
}): string {
  const config = resolveGuruConfig();
  const args = Args.fromMap({
    title: CLValue.newCLString(params.title),
    description: CLValue.newCLString(params.description),
    outcome_names: CLValue.newCLList(
      CLTypeString,
      params.outcomeNames.map((name) => CLValue.newCLString(name)),
    ),
    resolution_time: CLValue.newCLUint64(params.resolutionTimeMs),
  });

  return buildPackageContractCall({
    publicKeyHex: params.publicKeyHex,
    packageHash: config.marketPackageHash,
    entryPoint: "create_market",
    args,
    paymentMotes: config.defaultGasMotes,
  });
}
