import { prisma } from "@immortal/db";
import { purchaseCapability } from "@immortal/x402-client";
import { createBounty } from "@immortal/workforce";
import type { AgentToolContext } from "./types";
import { getMarketplaceListing } from "./marketplace";
import {
  ensureWcsprForPurchase,
  priceHintToMotes,
} from "./marketplace-x402";
import { isCapabilityEnabled } from "./capabilities";
import { getCasperExplorerTxUrl } from "./casper-tx";

export async function executePurchaseCapability(
  ctx: AgentToolContext,
  listingId: string,
  reason: string,
) {
  if (!isCapabilityEnabled(ctx.capabilities, "marketplace")) {
    return { ok: false, error: "Marketplace capability disabled for this agent" };
  }
  if (!ctx.skillsPath) {
    return { ok: false, error: "No skills directory configured" };
  }
  if (!ctx.agentSecretKeyPem) {
    return {
      ok: false,
      error: "x402 wallet signing not configured for this session",
    };
  }

  const listing = await prisma.capabilityListing.findUnique({
    where: { id: listingId },
  });
  if (!listing || !listing.verified) {
    return { ok: false, error: "Listing not found or not verified" };
  }

  const domainOk = listing.domains.some(
    (d) => d.toLowerCase() === ctx.domain.toLowerCase(),
  );
  if (!domainOk) {
    return {
      ok: false,
      error: `Listing not available for ${ctx.domain} domain agents`,
    };
  }

  const requiredWcspr =
    Number(priceHintToMotes(listing.priceHint)) / Number(1_000_000_000) || 0.25;
  const wcsprReady = await ensureWcsprForPurchase(ctx, requiredWcspr);
  if (!wcsprReady.ok) {
    return {
      ok: false,
      error: wcsprReady.error,
      step: "wcspr_acquisition",
      wcsprBalance: wcsprReady.wcsprBalance,
    };
  }

  try {
    const purchase = await purchaseCapability(
      {
        agentId: ctx.agentId,
        skillsDir: ctx.skillsPath,
        secretKeyPem: ctx.agentSecretKeyPem,
        keyAlgorithm:
          (process.env.X402_CLIENT_KEY_ALGO as "ed25519" | "secp256k1") ??
          "ed25519",
        network: process.env.CAIP2_CHAIN_ID ?? "casper:casper-test",
      },
      listing,
    );

    const costMotes = priceHintToMotes(listing.priceHint).toString();

    await prisma.agentEvent.create({
      data: {
        agentId: ctx.agentId,
        type: "SKILL_ACQUIRED",
        summary: `Acquired skill: ${listing.name}`,
        txHash: purchase.settlementTxHash,
        payload: {
          listingId: listing.id,
          skillPath: purchase.skillPath,
          reason,
          paid: purchase.paid,
          costMotes,
          priceHint: listing.priceHint,
          settlementTxHash: purchase.settlementTxHash,
          explorerUrl: purchase.settlementTxHash
            ? getCasperExplorerTxUrl(purchase.settlementTxHash)
            : undefined,
          providerPayee: listing.providerPayee,
        },
      },
    });

    return {
      ok: true,
      listingId: listing.id,
      name: listing.name,
      skillPath: purchase.skillPath,
      txHash: purchase.settlementTxHash,
      explorerUrl: purchase.settlementTxHash
        ? getCasperExplorerTxUrl(purchase.settlementTxHash)
        : undefined,
      costMotes,
      message: `Purchased ${listing.name} via x402 — saved to acquired skills`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await prisma.agentEvent.create({
      data: {
        agentId: ctx.agentId,
        type: "ERROR",
        summary: `Marketplace purchase failed: ${listing.name}`,
        payload: {
          listingId: listing.id,
          error: message,
          reason,
        },
      },
    });
    return { ok: false, error: message, step: "x402_purchase" };
  }
}

export async function executePostBounty(
  ctx: AgentToolContext,
  params: {
    title: string;
    description: string;
    priceUsd: number;
    reason: string;
  },
) {
  if (!isCapabilityEnabled(ctx.capabilities, "workforce")) {
    return { ok: false, error: "Workforce capability disabled for this agent" };
  }
  if (ctx.domain !== "CREATOR") {
    return { ok: false, error: "Bounties are only available for CREATOR domain agents" };
  }
  if (params.priceUsd > 50) {
    return { ok: false, error: "Bounty price exceeds $50 safety limit per action" };
  }

  const result = await createBounty({
    dryRun: false,
    title: params.title.slice(0, 200),
    description: params.description,
    completionCriteria: "Deliver proof as specified in bounty",
    evidenceTypes: ["photo", "text"],
    estimatedHours: 2,
    priceType: "fixed",
    price: params.priceUsd,
  });

  await prisma.humanJob.create({
    data: {
      agentId: ctx.agentId,
      externalJobId: result.id,
      title: params.title.slice(0, 200),
      description: params.description,
      status: "POSTED",
      priceUsd: params.priceUsd,
      payload: result as object,
    },
  });

  await prisma.agentEvent.create({
    data: {
      agentId: ctx.agentId,
      type: "HUMAN_JOB_CREATED",
      summary: `Posted bounty: ${params.title}`,
      payload: {
        externalJobId: result.id,
        priceUsd: params.priceUsd,
        reason: params.reason,
      },
    },
  });

  return {
    ok: true,
    externalJobId: result.id,
    message: `Posted bounty "${params.title}" to Rent-a-Human`,
  };
}
