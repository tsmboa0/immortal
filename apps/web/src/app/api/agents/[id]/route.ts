import { NextResponse } from "next/server";
import { estimateCyclesPerDay } from "@immortal/agent-runtime/cycle-schedule";
import { prisma, AgentMode, AgentStatus } from "@immortal/db";
import { getCreatorSession } from "@/lib/session";
import { toJsonSafe } from "@/lib/serialize-json";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const creator = await getCreatorSession();
  if (!creator) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const agent = await prisma.agent.findFirst({
    where: { id, creatorId: creator.id },
  });
  if (!agent) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json(toJsonSafe({ agent }));
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const creator = await getCreatorSession();
  if (!creator) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const agent = await prisma.agent.findFirst({
    where: { id, creatorId: creator.id },
  });
  if (!agent) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await request.json();
  const {
    name,
    mission,
    profileImageUrl,
    mode,
    capabilities,
    guardrails,
    status,
    sweepFrequencyDays,
    creditTopUpPercent,
    creditAutoTopUpEnabled,
    operatingReserveCspr,
    spendCapPerActionCspr,
  } = body;

  const data: Record<string, unknown> = {};

  if (typeof name === "string" && name.trim()) data.name = name.trim();
  if (typeof mission === "string" && mission.trim()) data.mission = mission.trim();
  if ("profileImageUrl" in body) data.profileImageUrl = profileImageUrl || null;
  if (typeof guardrails === "string") data.guardrails = guardrails || null;
  if (capabilities && typeof capabilities === "object") data.capabilities = capabilities;

  if (mode && Object.values(AgentMode).includes(mode)) {
    data.mode = mode;
    data.cyclesPerDay = estimateCyclesPerDay(mode as AgentMode);
  }

  if (status && Object.values(AgentStatus).includes(status)) {
    data.status = status;
  }

  if ("sweepFrequencyDays" in body) {
    if (body.sweepFrequencyDays === null || body.sweepFrequencyDays === "") {
      data.sweepFrequencyDays = null;
    } else {
      const days = Number.parseInt(String(body.sweepFrequencyDays), 10);
      if (!Number.isFinite(days) || days < 1) {
        return NextResponse.json(
          { error: "Sweep frequency must be at least 1 day, or disabled" },
          { status: 400 },
        );
      }
      data.sweepFrequencyDays = days;
    }
  }

  if ("creditTopUpPercent" in body) {
    const pct = Number(body.creditTopUpPercent);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      return NextResponse.json(
        { error: "Credit top-up percent must be between 0 and 100" },
        { status: 400 },
      );
    }
    data.creditTopUpPercent = Math.round(pct);
  }

  if (typeof creditAutoTopUpEnabled === "boolean") {
    data.creditAutoTopUpEnabled = creditAutoTopUpEnabled;
  }

  if ("operatingReserveCspr" in body) {
    const cspr = Number(body.operatingReserveCspr);
    if (!Number.isFinite(cspr) || cspr < 1 || cspr > 10_000) {
      return NextResponse.json(
        { error: "Operating reserve must be between 1 and 10,000 CSPR" },
        { status: 400 },
      );
    }
    data.operatingReserveMotes = BigInt(Math.round(cspr * 1_000_000_000));
  }

  if ("spendCapPerActionCspr" in body) {
    const cspr = Number(body.spendCapPerActionCspr);
    if (!Number.isFinite(cspr) || cspr < 1 || cspr > 10_000) {
      return NextResponse.json(
        { error: "Spend cap per action must be between 1 and 10,000 CSPR" },
        { status: 400 },
      );
    }
    data.spendCapPerAction = BigInt(Math.round(cspr * 1_000_000_000));
  }

  const updated = await prisma.agent.update({
    where: { id },
    data,
  });

  return NextResponse.json(toJsonSafe({ agent: updated }));
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const creator = await getCreatorSession();
  if (!creator) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const agent = await prisma.agent.findFirst({
    where: { id, creatorId: creator.id },
    select: { id: true, name: true },
  });
  if (!agent) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await prisma.agent.delete({ where: { id: agent.id } });

  return NextResponse.json({
    ok: true,
    deleted: true,
    agentId: agent.id,
    message: `Agent "${agent.name}" permanently deleted`,
  });
}
