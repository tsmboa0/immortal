import {
  buildDefiAlphaMarkdown,
  buildTokenSnapshotMarkdown,
} from "@immortal/opportunity-engine";

export async function loadCapabilityContent(
  capabilityId: string,
): Promise<{ capability: string; content: string; price: string }> {
  switch (capabilityId) {
    case "token-snapshot": {
      const content = await buildTokenSnapshotMarkdown();
      return { capability: capabilityId, content, price: "0.10 WCSPR" };
    }
    case "defi-alpha": {
      const content = await buildDefiAlphaMarkdown();
      return { capability: capabilityId, content, price: "0.25 WCSPR" };
    }
    case "ecosystem-research": {
      return {
        capability: capabilityId,
        content:
          "# Ecosystem Research\n\nFounder opportunity: lightweight Odra registry utilities on Casper Testnet.\n\n## Signals\n- Agent registry contracts gaining adoption\n- x402 micropayments for agent-to-agent skills\n- DeFi agents rotating between stake, LP, and research purchases\n",
        price: "0.15 WCSPR",
      };
    }
    default:
      throw new Error(`Unknown capability: ${capabilityId}`);
  }
}

export function capabilityIdFromPath(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}
