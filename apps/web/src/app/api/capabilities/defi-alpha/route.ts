import { NextResponse } from "next/server";
import { buildDefiAlphaMarkdown } from "@immortal/opportunity-engine";

export async function GET() {
  try {
    const content = await buildDefiAlphaMarkdown();
    return NextResponse.json({
      capability: "defi-alpha",
      content,
      price: "0.25 CSPR",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({
      capability: "defi-alpha",
      content: `# DeFi Alpha\n\nLive scan failed: ${message}`,
      price: "0.25 CSPR",
    });
  }
}
