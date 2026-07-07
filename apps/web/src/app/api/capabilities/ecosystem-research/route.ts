import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    capability: "ecosystem-research",
    content: "# Ecosystem Research\n\nFounder opportunity: lightweight Odra registry utilities on Testnet.",
    price: "0.15 CSPR",
  });
}
