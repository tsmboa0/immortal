import { NextResponse } from "next/server";

/** @deprecated Use POST /api/agents/deploy/prepare then /complete */
export async function POST() {
  return NextResponse.json(
    {
      error:
        "Use deploy/prepare then sign with CSPR.click and deploy/complete",
    },
    { status: 410 },
  );
}
