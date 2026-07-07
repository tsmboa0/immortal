import { PublicKey } from "casper-js-sdk";
import {
  buildDeltaDepositLongDeploy,
  buildDeltaWcsprApproveDeploy,
} from "../packages/agent-tools/src/casper-delta/deploy";
import { buildGuruPredictDeployAsync } from "../packages/agent-tools/src/cspr-guru/deploy";
import { listActiveMarkets } from "../packages/agent-tools/src/cspr-guru/config";
import { prepareTransaction } from "../packages/agent-runtime/src/casper-sign";

const TEST_PK =
  "01de95e07c74f64344fadd8d943e3c6ee59f127ac8844a2c3e5b06fd794e32bd5b";

async function main() {
  console.log("=== CSPR.guru markets ===");
  const markets = await listActiveMarkets({ pageSize: 2 });
  console.log(
    markets.data.map((m) => ({ id: m.id, title: m.title, odds: m.odds })),
  );

  console.log("\n=== Delta approve deploy ===");
  const approve = buildDeltaWcsprApproveDeploy({
    publicKeyHex: TEST_PK,
    amountWcspr: "1",
  });
  prepareTransaction(approve);
  console.log("approve ok, bytes:", approve.length);

  console.log("\n=== Delta deposit_long deploy ===");
  const long = buildDeltaDepositLongDeploy({
    publicKeyHex: TEST_PK,
    amountWcspr: "1",
  });
  prepareTransaction(long);
  console.log("deposit_long ok, bytes:", long.length);

  console.log("\n=== Guru predict deploy ===");
  const marketId = markets.data[0]?.marketId ?? markets.data[0]?.id ?? 1;
  const predict = await buildGuruPredictDeployAsync({
    publicKeyHex: TEST_PK,
    marketId,
    outcomeIndex: 0,
    betCspr: "0.5",
  });
  prepareTransaction(predict);
  console.log("predict ok, bytes:", predict.length, "market", marketId);

  console.log("\n=== ALL DEPLOY BUILDERS OK ===");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
