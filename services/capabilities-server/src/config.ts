import type { Network } from "@x402/core/types";

export interface CapabilityRouteConfig {
  path: string;
  price: string;
  description: string;
  mimeType: string;
}

export interface CapabilitiesServerEnv {
  port: number;
  payeeAddress: string;
  facilitatorURL: string;
  chainID: Network;
  assetPackage: string;
  assetName: string;
  assetSymbol: string;
  assetDecimals: number;
  routes: CapabilityRouteConfig[];
}

function required(name: string): string {
  const value = process.env[name];
  if (!value?.trim()) {
    throw new Error(`${name} environment variable is required`);
  }
  return value.trim();
}

export function parseCapabilitiesServerEnv(): CapabilitiesServerEnv {
  const port = parseInt(process.env.CAPABILITIES_PORT || "4021", 10);
  if (Number.isNaN(port) || port <= 0) {
    throw new Error(`Invalid CAPABILITIES_PORT: ${process.env.CAPABILITIES_PORT}`);
  }

  const assetPackage = (
    process.env.X402_ASSET_PACKAGE ??
    "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e"
  ).replace(/^hash-/, "");

  return {
    port,
    payeeAddress: required("X402_PAYEE_ADDRESS"),
    facilitatorURL:
      process.env.FACILITATOR_URL ??
      process.env.X402_FACILITATOR_URL ??
      "http://localhost:4022",
    chainID: (process.env.CAIP2_CHAIN_ID ??
      "casper:casper-test") as Network,
    assetPackage,
    assetName: process.env.X402_ASSET_NAME ?? "Wrapped CSPR",
    assetSymbol: process.env.X402_ASSET_SYMBOL ?? "WCSPR",
    assetDecimals: parseInt(process.env.X402_ASSET_DECIMALS ?? "9", 10),
    routes: [
      {
        path: "/api/capabilities/token-snapshot",
        price: process.env.X402_PRICE_TOKEN_SNAPSHOT ?? "$0.10",
        description: "CSPR.cloud indexed token rates snapshot",
        mimeType: "application/json",
      },
      {
        path: "/api/capabilities/defi-alpha",
        price: process.env.X402_PRICE_DEFI_ALPHA ?? "$0.25",
        description: "Curated DeFi alpha brief for agents",
        mimeType: "application/json",
      },
      {
        path: "/api/capabilities/ecosystem-research",
        price: process.env.X402_PRICE_ECOSYSTEM_RESEARCH ?? "$0.15",
        description: "Ecosystem research pack",
        mimeType: "application/json",
      },
    ],
  };
}

export function priceToMotes(price: string, decimals = 9): string {
  const match = price.match(/^\$?(\d+(?:\.\d+)?)/);
  if (!match) return String(10 ** decimals);
  const amount = Number(match[1]);
  return String(Math.round(amount * 10 ** decimals));
}
