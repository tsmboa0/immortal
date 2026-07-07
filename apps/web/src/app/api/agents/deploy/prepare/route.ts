import { NextResponse } from "next/server";
import { prisma } from "@immortal/db";
import { getCreatorSession } from "@/lib/session";
import { prepareAgentDeploy, type DeployFormBody } from "@/lib/agent-deploy";

export async function POST(request: Request) {
  const creator = await getCreatorSession();
  if (!creator) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as DeployFormBody & {
    telegramUsername?: string;
    nextOfKinPublicKey?: string;
  };

  const normalizedTelegram =
    typeof body.telegramUsername === "string" && body.telegramUsername.trim()
      ? body.telegramUsername.trim().startsWith("@")
        ? body.telegramUsername.trim()
        : `@${body.telegramUsername.trim()}`
      : creator.telegramUsername;

  if (
    normalizedTelegram &&
    !/^@[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(normalizedTelegram)
  ) {
    return NextResponse.json(
      { error: "Invalid Telegram username format" },
      { status: 400 },
    );
  }

  if (normalizedTelegram && normalizedTelegram !== creator.telegramUsername) {
    await prisma.creator.update({
      where: { id: creator.id },
      data: { telegramUsername: normalizedTelegram },
    });
  }

  if (
    typeof body.nextOfKinPublicKey === "string" &&
    body.nextOfKinPublicKey.trim() &&
    body.nextOfKinPublicKey.trim() !== creator.nextOfKinPublicKey
  ) {
    await prisma.creator.update({
      where: { id: creator.id },
      data: { nextOfKinPublicKey: body.nextOfKinPublicKey.trim() },
    });
  }

  try {
    const prepared = await prepareAgentDeploy({
      creatorId: creator.id,
      creatorPublicKey: creator.publicKey,
      body,
    });

    return NextResponse.json(prepared);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Prepare failed";
    const status = message.includes("AGENT_REGISTRY_PACKAGE_HASH")
      ? 503
      : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
