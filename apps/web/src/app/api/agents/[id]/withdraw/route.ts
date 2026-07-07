import { NextResponse } from "next/server";
import { prisma } from "@immortal/db";
import {
  buildWithdrawableAssets,
  fetchAgentPortfolio,
} from "@immortal/agent-tools";
import {
  executeAgentSweep,
  executeAgentTokenWithdraw,
} from "@immortal/agent-runtime";
import { getCreatorSession } from "@/lib/session";
import { getCasperExplorerTxUrl } from "@/lib/casper-explorer";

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
    include: { creator: true },
  });
  if (!agent) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    /* empty body */
  }

  const token =
    typeof body.token === "string" && body.token.trim()
      ? body.token.trim().toUpperCase()
      : "CSPR";

  if (token === "CSPR") {
    const amountCspr = Number(body.amountCspr);
    if (!Number.isFinite(amountCspr) || amountCspr <= 0) {
      return NextResponse.json(
        { error: "Enter a withdrawal amount greater than 0 CSPR" },
        { status: 400 },
      );
    }

    const withdrawMotes = BigInt(Math.round(amountCspr * 1e9));
    const result = await executeAgentSweep(agent.id, {
      reason: "manual",
      withdrawMotes,
    });

    if (result.skipped) {
      return NextResponse.json({ error: result.message }, { status: 400 });
    }
    if (!result.ok) {
      return NextResponse.json({ error: result.message }, { status: 502 });
    }

    const txHash = result.transfers.find((t) => t.txHash)?.txHash;
    return NextResponse.json({
      ok: true,
      token: "CSPR",
      amountCspr,
      txHash,
      explorerUrl: txHash ? getCasperExplorerTxUrl(txHash) : undefined,
      destination: agent.creator.publicKey,
      message: result.message,
    });
  }

  const portfolio = await fetchAgentPortfolio(agent.operatingPublicKey);
  const asset = buildWithdrawableAssets(portfolio).find(
    (entry) => entry.symbol.toUpperCase() === token,
  );

  if (!asset || asset.kind !== "token") {
    return NextResponse.json(
      { error: `No ${token} balance available to withdraw` },
      { status: 400 },
    );
  }

  if (!asset.contractPackageHash) {
    return NextResponse.json(
      { error: `Missing contract info for ${token}` },
      { status: 400 },
    );
  }

  const amount =
    typeof body.amount === "string" || typeof body.amount === "number"
      ? String(body.amount)
      : undefined;

  if (!amount) {
    return NextResponse.json(
      { error: `Enter an amount greater than 0 ${token}` },
      { status: 400 },
    );
  }

  const result = await executeAgentTokenWithdraw(agent.id, {
    tokenSymbol: asset.symbol,
    contractPackageHash: asset.contractPackageHash,
    amount,
    decimals: asset.decimals,
  });

  if (result.skipped) {
    return NextResponse.json({ error: result.message }, { status: 400 });
  }
  if (!result.ok) {
    return NextResponse.json({ error: result.message }, { status: 502 });
  }

  const txHash = result.transfers.find((t) => t.txHash)?.txHash;
  return NextResponse.json({
    ok: true,
    token: asset.symbol,
    amount,
    txHash,
    explorerUrl: txHash ? getCasperExplorerTxUrl(txHash) : undefined,
    destination: agent.creator.publicKey,
    message: result.message,
  });
}
