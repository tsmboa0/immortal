import { prisma } from "@immortal/db";
import { callCsprTradeMcp } from "@immortal/agent-tools";
import { decryptAgentSecretKey } from "./agent-crypto";
import { normalizeCasperPublicKey } from "./casper-keys";
import {
  parseHumanTokenAmount,
  transferTokenAmount,
} from "./casper-token-transfer";
import type { SweepResult, SweepTransferLeg } from "./sweep";

export interface TokenWithdrawOptions {
  tokenSymbol: string;
  contractPackageHash: string;
  /** Human-readable amount, e.g. "1.097" */
  amount?: string;
  /** Raw atomic units — used for max withdrawals */
  amountRaw?: bigint;
  decimals?: number;
}

export async function executeAgentTokenWithdraw(
  agentId: string,
  options: TokenWithdrawOptions,
): Promise<SweepResult> {
  const agent = await prisma.agent.findUnique({
    where: { id: agentId },
    include: { creator: true },
  });

  const baseResult = {
    reserveMotes: agent?.operatingReserveMotes.toString() ?? "0",
    balanceBeforeMotes: "0",
    computePercent: 0,
    transfers: [] as SweepTransferLeg[],
  };

  if (!agent) {
    return {
      ...baseResult,
      ok: false,
      skipped: true,
      message: "Agent not found",
    };
  }

  const creatorPublicKey = normalizeCasperPublicKey(agent.creator.publicKey);
  const decimals = options.decimals ?? 9;

  let amountRaw = options.amountRaw;
  if (amountRaw == null) {
    if (!options.amount) {
      return {
        ...baseResult,
        ok: false,
        skipped: true,
        message: "Token withdrawal requires an amount",
      };
    }
    try {
      amountRaw = parseHumanTokenAmount(options.amount, decimals);
    } catch {
      return {
        ...baseResult,
        ok: false,
        skipped: true,
        message: "Invalid token amount",
      };
    }
  }

  if (amountRaw <= BigInt(0)) {
    return {
      ...baseResult,
      ok: false,
      skipped: true,
      message: "Withdrawal amount must be greater than 0",
    };
  }

  const balanceRaw = await callCsprTradeMcp(
    "get_token_balance",
    { token: options.tokenSymbol },
    agent.operatingPublicKey,
  );
  const balanceObj =
    balanceRaw && typeof balanceRaw === "object"
      ? (balanceRaw as Record<string, unknown>)
      : null;
  const onChainBalanceRaw = balanceObj?.balance ?? balanceObj?.amount;
  if (typeof onChainBalanceRaw === "string" && /^\d+$/.test(onChainBalanceRaw)) {
    const available = BigInt(onChainBalanceRaw);
    if (amountRaw > available) {
      const displayAvailable = (
        Number(available) / 10 ** decimals
      ).toLocaleString("en-US", {
        maximumFractionDigits: Math.min(decimals, 6),
      });
      return {
        ...baseResult,
        ok: false,
        skipped: true,
        message: `Insufficient ${options.tokenSymbol} balance (available: ${displayAvailable})`,
      };
    }
  }

  const secretKeyPem = decryptAgentSecretKey(agent.encryptedSecretKey);

  try {
    const { txHash } = await transferTokenAmount({
      secretKeyPem,
      targetPublicKey: creatorPublicKey,
      contractPackageHash: options.contractPackageHash,
      amountRaw,
    });

    const display =
      options.amount ??
      (Number(amountRaw) / 10 ** decimals).toLocaleString("en-US", {
        maximumFractionDigits: Math.min(decimals, 6),
      });

    const transfers: SweepTransferLeg[] = [
      {
        label: "creator_token_withdrawal",
        targetPublicKey: creatorPublicKey,
        amountMotes: amountRaw.toString(),
        txHash,
      },
    ];

    await prisma.agentEvent.create({
      data: {
        agentId,
        type: "SWEEP",
        summary: `Withdrawal — ${display} ${options.tokenSymbol} sent to creator`,
        payload: {
          reason: "manual",
          mode: "token_withdrawal",
          tokenSymbol: options.tokenSymbol,
          contractPackageHash: options.contractPackageHash,
          amountRaw: amountRaw.toString(),
          decimals,
          creatorPublicKey,
          transfers,
        } as object,
        txHash,
      },
    });

    return {
      ...baseResult,
      ok: true,
      skipped: false,
      message: `Withdrew ${display} ${options.tokenSymbol} to your wallet`,
      transfers,
    };
  } catch (error) {
    await prisma.agentEvent.create({
      data: {
        agentId,
        type: "ERROR",
        summary: `${options.tokenSymbol} withdrawal failed`,
        payload: {
          error: error instanceof Error ? error.message : String(error),
          tokenSymbol: options.tokenSymbol,
        } as object,
      },
    });

    return {
      ...baseResult,
      ok: false,
      skipped: false,
      message:
        error instanceof Error
          ? error.message
          : `${options.tokenSymbol} withdrawal failed`,
    };
  }
}
