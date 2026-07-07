import { NextResponse } from "next/server";
import { getCreatorSession } from "@/lib/session";
import { completeAgentDeploy } from "@/lib/agent-deploy";

export async function POST(request: Request) {
  const creator = await getCreatorSession();
  if (!creator) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { agentId, registryTxHash } = await request.json();
  if (!agentId || !registryTxHash) {
    return NextResponse.json(
      { error: "agentId and registryTxHash required" },
      { status: 400 },
    );
  }

  try {
    const result = await completeAgentDeploy({
      creatorId: creator.id,
      agentId,
      registryTxHash,
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Complete failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
