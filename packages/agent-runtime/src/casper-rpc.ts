import { HttpHandler, RpcClient } from "casper-js-sdk";

const DEFAULT_NODE = "https://node.testnet.cspr.cloud";

export function getCasperRpcEndpoint(): string {
  const node = process.env.CASPER_NODE ?? DEFAULT_NODE;
  const trimmed = node.replace(/\/$/, "");
  return trimmed.endsWith("/rpc") ? trimmed : `${trimmed}/rpc`;
}

export function getRpcClient(): RpcClient {
  const handler = new HttpHandler(getCasperRpcEndpoint(), "fetch");
  const apiKey = process.env.CASPER_CLOUD_API_KEY;
  if (apiKey) {
    handler.setCustomHeaders({ authorization: apiKey });
  }
  return new RpcClient(handler);
}
