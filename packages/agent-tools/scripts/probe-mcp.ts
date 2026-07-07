import { callCsprTradeMcp, listCsprTradeMcpTools } from "../src/cspr-trade-mcp";

async function main() {
  const tools = await listCsprTradeMcpTools();
  console.log(`Listed ${tools.length} MCP tools`);

  const quote = await callCsprTradeMcp("get_quote", {
    token_in: "CSPR",
    token_out: "sCSPR",
    amount: "100",
    type: "exact_in",
  });
  console.log("get_quote sample:", JSON.stringify(quote).slice(0, 400));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
