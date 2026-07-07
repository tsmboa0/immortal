import { NextResponse } from "next/server";
import { buildTokenSnapshotMarkdown } from "@immortal/opportunity-engine";

export async function GET() {
  try {
    const content = await buildTokenSnapshotMarkdown();
    return NextResponse.json({
      capability: "token-snapshot",
      content,
      price: "0.1 CSPR",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({
      capability: "token-snapshot",
      content: `# Token Snapshot\n\nLive scan failed: ${message}`,
      price: "0.1 CSPR",
    });
  }
}
