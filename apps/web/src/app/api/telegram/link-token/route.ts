import { randomBytes } from "crypto";
import { prisma } from "@immortal/db";
import { getCreatorSession } from "@/lib/session";

export async function POST() {
  const creator = await getCreatorSession();
  if (!creator) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const token = randomBytes(16).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  await prisma.telegramLinkToken.create({
    data: { creatorId: creator.id, token, expiresAt },
  });

  const botUsername = process.env.TELEGRAM_BOT_USERNAME ?? "ImmortalAgentBot";
  const linkUrl = `https://t.me/${botUsername}?start=${token}`;

  return Response.json({ linkUrl, token, expiresAt });
}
