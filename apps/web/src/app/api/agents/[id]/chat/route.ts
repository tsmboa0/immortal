import { NextResponse } from "next/server";
import { prisma } from "@immortal/db";
import {
  runOperatorChat,
  resolveCreatorModel,
  isLlmRateLimitError,
  isLlmContextTooLargeError,
} from "@immortal/agent-runtime";
import { getCreatorSession } from "@/lib/session";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const creator = await getCreatorSession();
  if (!creator) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const agent = await prisma.agent.findFirst({
    where: { id, creatorId: creator.id },
  });
  if (!agent) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { message, history = [] } = await request.json();
  if (!message || typeof message !== "string") {
    return NextResponse.json({ error: "message required" }, { status: 400 });
  }

  const model = await resolveCreatorModel(creator.id);
  if (!model) {
    return NextResponse.json(
      {
        error:
          "AI model not configured — add a default model in Settings → Models or set GROQ_API_KEY / OPENAI_API_KEY on the server",
      },
      { status: 503 },
    );
  }

  let reply: string;
  try {
    reply = await runOperatorChat({
      agent,
      message,
      history,
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Chat failed";
    return NextResponse.json(
      { error: errorMessage },
      {
        status: isLlmRateLimitError(error)
          ? 429
          : isLlmContextTooLargeError(error)
            ? 413
            : 500,
      },
    );
  }

  await prisma.agentEvent.create({
    data: {
      agentId: agent.id,
      type: "ACTION_EXECUTED",
      summary: `Operator chat: "${message.slice(0, 80)}${message.length > 80 ? "…" : ""}"`,
      payload: { channel: "dashboard_chat", replyPreview: reply.slice(0, 120) },
    },
  });

  return NextResponse.json({ reply });
}
