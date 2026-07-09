import { NextResponse } from "next/server";
import { prisma } from "@immortal/db";
import { cookies } from "next/headers";
import { extractRequestMeta } from "@/lib/request-meta";
import { toJsonSafe } from "@/lib/serialize-json";

export async function POST(request: Request) {
  const { publicKey, accountHash } = await request.json();

  if (!publicKey || typeof publicKey !== "string") {
    return NextResponse.json({ error: "publicKey required" }, { status: 400 });
  }

  const normalizedKey = publicKey.trim().toLowerCase();
  const meta = extractRequestMeta(request);
  const now = new Date();

  const existing = await prisma.creator.findFirst({
    where: {
      publicKey: { equals: normalizedKey, mode: "insensitive" },
    },
  });

  const creator = existing
    ? await prisma.creator.update({
        where: { id: existing.id },
        data: {
          publicKey: normalizedKey,
          accountHash: accountHash ?? undefined,
          lastLoginIp: meta.ip,
          lastLoginLocation: meta.location,
          lastLoginAt: now,
        },
      })
    : await prisma.creator.create({
        data: {
          publicKey: normalizedKey,
          accountHash: accountHash ?? null,
          signupIp: meta.ip,
          signupLocation: meta.location,
          lastLoginIp: meta.ip,
          lastLoginLocation: meta.location,
          lastLoginAt: now,
        },
      });

  const cookieStore = await cookies();
  cookieStore.set("creatorId", creator.id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  cookieStore.set("publicKey", normalizedKey, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  return NextResponse.json({ creatorId: creator.id, publicKey: creator.publicKey });
}

export async function GET() {
  const cookieStore = await cookies();
  const creatorId = cookieStore.get("creatorId")?.value;

  if (!creatorId) {
    return NextResponse.json({ authenticated: false });
  }

  const creator = await prisma.creator.findUnique({
    where: { id: creatorId },
    include: { agents: { orderBy: { createdAt: "desc" } } },
  });

  if (!creator) {
    return NextResponse.json({ authenticated: false });
  }

  return NextResponse.json(
    toJsonSafe({
      authenticated: true,
      creator: {
        id: creator.id,
        publicKey: creator.publicKey,
        email: creator.email,
        telegramUsername: creator.telegramUsername,
        nextOfKinPublicKey: creator.nextOfKinPublicKey,
        telegramLinked: Boolean(
          creator.telegramChatId || creator.telegramUsername,
        ),
        telegramChatId: creator.telegramChatId,
        agents: creator.agents,
      },
    }),
  );
}

export async function DELETE() {
  const cookieStore = await cookies();
  cookieStore.delete("creatorId");
  cookieStore.delete("publicKey");
  return NextResponse.json({ ok: true });
}
