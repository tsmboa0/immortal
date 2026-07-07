import { callCsprTradeSdk, CSPR_TRADE_SDK_TOOLS } from "./cspr-trade-sdk";

/** Agents sign locally — never expose submit to the LLM tool surface. */
export const CSPR_TRADE_BLOCKED_TOOLS = new Set(["submit_transaction"]);

export interface CsprTradeMcpToolMeta {
  name: string;
  description: string;
}

/** @deprecated Use SDK submit via agent runtime; kept for internal fallback. */
export async function submitCsprTradeSignedDeploy(
  signedDeployJson: string,
): Promise<unknown> {
  return callCsprTradeSdk("submit_transaction", {
    signed_deploy_json: signedDeployJson,
  });
}

export async function callCsprTradeMcp(
  toolName: string,
  args: Record<string, unknown> = {},
  operatingPublicKey?: string,
): Promise<unknown> {
  if (CSPR_TRADE_BLOCKED_TOOLS.has(toolName)) {
    return {
      error: `${toolName} is disabled — use cspr_trade_sign_and_submit after build_*`,
    };
  }

  return callCsprTradeSdk(toolName, args, operatingPublicKey);
}

export async function listCsprTradeMcpTools(): Promise<CsprTradeMcpToolMeta[]> {
  return CSPR_TRADE_SDK_TOOLS.map((t) => ({
    name: t.name,
    description: t.description,
  }));
}

export async function closeCsprTradeMcpClient(): Promise<void> {
  /* SDK client is in-process; nothing to close */
}
