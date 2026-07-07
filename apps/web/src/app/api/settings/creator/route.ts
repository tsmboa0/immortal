import { prisma } from "@immortal/db";
import { getCreatorSession } from "@/lib/session";

function normalizeTelegramUsername(raw: string) {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.startsWith("@") ? trimmed : `@${trimmed}`;
}

export async function PUT(request: Request) {
  const creator = await getCreatorSession();
  if (!creator) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const { nextOfKinPublicKey, telegramUsername, email } = body;

  const data: {
    nextOfKinPublicKey?: string | null;
    telegramUsername?: string | null;
    email?: string | null;
  } = {};

  if ("nextOfKinPublicKey" in body) {
    data.nextOfKinPublicKey = nextOfKinPublicKey?.trim() || null;
  }

  if ("email" in body) {
    const normalized = email?.trim() || null;
    if (normalized && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      return Response.json({ error: "Invalid email address" }, { status: 400 });
    }
    data.email = normalized;
  }

  if ("telegramUsername" in body) {
    const normalized = normalizeTelegramUsername(telegramUsername ?? "");
    if (!normalized || !/^@[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(normalized)) {
      return Response.json(
        { error: "Invalid Telegram username. Use format @username" },
        { status: 400 },
      );
    }
    data.telegramUsername = normalized;
  }

  if (Object.keys(data).length === 0) {
    return Response.json({ error: "No fields to update" }, { status: 400 });
  }

  await prisma.creator.update({
    where: { id: creator.id },
    data,
  });

  return Response.json({ ok: true });
}
