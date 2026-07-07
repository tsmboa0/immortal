import { prisma } from "@immortal/db";
import { callCsprTradeSdk } from "../packages/agent-tools/src/cspr-trade-sdk";
import {
  fetchAgentPortfolio,
  buildWithdrawableAssets,
} from "../packages/agent-tools/src/portfolio";

async function main() {
  const agent = await prisma.agent.findFirst({
    where: { id: "cd5654e229b3f255" },
  });
  if (!agent) throw new Error("agent not found");
  const pk = agent.operatingPublicKey;

  const bal = await callCsprTradeSdk("get_token_balance", {}, pk);
  console.log("raw token balance:", JSON.stringify(bal, null, 2).slice(0, 2000));

  const p = await fetchAgentPortfolio(pk);
  console.log("\nwithdraw assets:", JSON.stringify(buildWithdrawableAssets(p), null, 2));

  for (const [tin, tout, amt] of [
    ["sCSPR", "CSPR", "10"],
    ["WUSDT", "CSPR", "1"],
    ["CSPR", "WUSDT", "10"],
    ["sCSPR", "WUSDT", "100"],
  ] as const) {
    try {
      const q = await callCsprTradeSdk(
        "get_quote",
        { token_in: tin, token_out: tout, amount: amt, type: "exact_in" },
        pk,
      );
      const err =
        q && typeof q === "object" && "error" in q
          ? String((q as { error: unknown }).error)
          : null;
      const out =
        q && typeof q === "object"
          ? (q as Record<string, unknown>).amountOutFormatted ??
            (q as Record<string, unknown>).amountOut
          : null;
      console.log(`${tin} -> ${tout}:`, err ? `ERR ${err}` : `OK out=${out}`);
    } catch (e) {
      console.log(`${tin} -> ${tout}: EX`, e instanceof Error ? e.message : e);
    }
  }
}

main();
