import { normalizeCasperPublicKey } from "./casper-data";

const ACCOUNT_KEY_TOOLS = new Set([
  "get_native_cspr_balance",
  "get_token_balance",
  "get_liquidity_positions",
  "get_impermanent_loss",
  "get_portfolio_value",
  "get_position_status",
]);

const PUBLIC_KEY_TOOLS = new Set(["get_swap_history"]);

const SENDER_KEY_TOOLS = new Set([
  "build_swap",
  "build_approve_token",
  "build_add_liquidity",
  "build_remove_liquidity",
]);

export function enrichCsprTradeArgs(
  mcpToolName: string,
  args: Record<string, unknown>,
  operatingPublicKey: string,
): Record<string, unknown> {
  const out = { ...args };
  const normalizedKey = normalizeCasperPublicKey(operatingPublicKey);

  if (ACCOUNT_KEY_TOOLS.has(mcpToolName)) {
    if (typeof out.account_public_key === "string") {
      out.account_public_key = normalizeCasperPublicKey(out.account_public_key);
    } else if (normalizedKey) {
      out.account_public_key = normalizedKey;
    }
  }

  if (PUBLIC_KEY_TOOLS.has(mcpToolName)) {
    if (typeof out.public_key === "string") {
      out.public_key = normalizeCasperPublicKey(out.public_key);
    } else if (normalizedKey) {
      out.public_key = normalizedKey;
    }
  }

  if (SENDER_KEY_TOOLS.has(mcpToolName)) {
    if (typeof out.sender_public_key === "string") {
      out.sender_public_key = normalizeCasperPublicKey(out.sender_public_key);
    } else if (normalizedKey) {
      out.sender_public_key = normalizedKey;
    }
  }

  return out;
}
