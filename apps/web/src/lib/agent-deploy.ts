import { createHash, randomBytes, createCipheriv } from "crypto";
import path from "path";
import { estimateCyclesPerDay } from "@immortal/agent-runtime/cycle-schedule";
import {
  buildAgentRegistryRegisterDeploy,
  getRegistryPackageHash,
  getRegistryExplorerUrl,
  parseRegisterAgentId,
  waitForTransactionSuccess,
} from "@immortal/agent-runtime";
import {
  prisma,
  AgentStatus,
  DEFAULT_OPERATING_RESERVE_MOTES,
  DEFAULT_SPEND_CAP_PER_ACTION_MOTES,
  type AgentDomain,
  type AgentMode,
} from "@immortal/db";
import { generateKeyPair, copyBaseSkills, getDataRoot } from "@/lib/agent-keys";
import { defaultCapabilitiesForDeploy } from "@/lib/agent-capabilities";

export type DeployFormBody = {
  name: string;
  mission: string;
  domain: AgentDomain;
  mode: AgentMode;
  capabilities?: Record<string, boolean>;
  profileImageUrl?: string | null;
  telegramUsername?: string;
  nextOfKinPublicKey?: string;
};

function encryptSecret(secretKeyPem: string): string {
  const secret =
    process.env.AGENT_KEY_ENCRYPTION_SECRET ?? "dev-secret-32-chars-minimum!!";
  const key = createHash("sha256").update(secret).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(secretKeyPem, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64");
}

export async function prepareAgentDeploy(params: {
  creatorId: string;
  creatorPublicKey: string;
  body: DeployFormBody;
}) {
  const { name, mission, domain, mode, capabilities, profileImageUrl } =
    params.body;

  if (!name || !mission || !domain || !mode) {
    throw new Error("Missing required fields");
  }

  getRegistryPackageHash();

  const cyclesPerDay = estimateCyclesPerDay(mode);
  const { publicKeyHex, secretKeyPem } = await generateKeyPair();

  const agentId = createHash("sha256")
    .update(`${params.creatorId}-${name}-${Date.now()}`)
    .digest("hex")
    .slice(0, 16);

  const skillsPath = path.join(getDataRoot(), "agents", agentId, "skills");
  await copyBaseSkills(skillsPath);

  const metadata = {
    name,
    domain: domain.toLowerCase(),
    capabilities,
    version: 1,
    platform: "immortal",
    configHash: createHash("sha256")
      .update(JSON.stringify({ mission, mode }))
      .digest("hex"),
  };

  const metadataUri = `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/api/metadata/${agentId}`;

  const agent = await prisma.agent.create({
    data: {
      id: agentId,
      creatorId: params.creatorId,
      name,
      mission,
      domain,
      mode,
      cyclesPerDay,
      metadataUri,
      profileImageUrl: profileImageUrl || null,
      operatingPublicKey: publicKeyHex,
      encryptedSecretKey: encryptSecret(secretKeyPem),
      skillsPath,
      capabilities: capabilities ?? defaultCapabilitiesForDeploy(),
      creditAutoTopUpEnabled: true,
      status: AgentStatus.DEPLOYING,
      nextCycleAt: new Date(),
      creditBalance: 1000,
      spendCapDaily:
        mode === "AGGRESSIVE"
          ? BigInt(50_000_000_000)
          : mode === "MODERATE"
            ? BigInt(20_000_000_000)
            : BigInt(5_000_000_000),
      spendCapPerAction: DEFAULT_SPEND_CAP_PER_ACTION_MOTES,
      operatingReserveMotes: DEFAULT_OPERATING_RESERVE_MOTES,
    },
  });

  const unsignedTransaction = buildAgentRegistryRegisterDeploy({
    creatorPublicKey: params.creatorPublicKey,
    metadataUri,
  });

  return {
    agentId: agent.id,
    agentName: agent.name,
    operatingPublicKey: agent.operatingPublicKey,
    metadataUri,
    unsignedTransaction: JSON.parse(unsignedTransaction),
    metadata,
  };
}

export async function completeAgentDeploy(params: {
  creatorId: string;
  agentId: string;
  registryTxHash: string;
}) {
  const agent = await prisma.agent.findFirst({
    where: { id: params.agentId, creatorId: params.creatorId },
  });
  if (!agent) {
    throw new Error("Agent not found");
  }
  if (agent.status !== AgentStatus.DEPLOYING) {
    throw new Error("Agent is not awaiting on-chain registration");
  }

  const txHash = params.registryTxHash.replace(/^0x/i, "");
  await waitForTransactionSuccess(txHash);
  const onChainAgentId = await parseRegisterAgentId(
    txHash,
    agent.metadataUri ?? undefined,
  );
  const packageHash = getRegistryPackageHash();

  const updated = await prisma.agent.update({
    where: { id: agent.id },
    data: {
      status: AgentStatus.DRAFT,
      onChainAgentId,
      registryTxHash: txHash,
      registryPackageHash: `hash-${packageHash}`,
    },
  });

  await prisma.agentEvent.create({
    data: {
      agentId: agent.id,
      type: "ACTION_EXECUTED",
      summary: `Agent ${agent.name} registered on-chain (id ${onChainAgentId})`,
      txHash,
      payload: {
        onChainAgentId,
        registryPackageHash: `hash-${packageHash}`,
        metadataUri: agent.metadataUri,
        explorerUrl: getRegistryExplorerUrl(txHash),
      },
    },
  });

  return {
    agentId: updated.id,
    operatingPublicKey: updated.operatingPublicKey,
    metadataUri: updated.metadataUri,
    onChainAgentId,
    registryTxHash: txHash,
    registryPackageHash: `hash-${packageHash}`,
    explorerUrl: getRegistryExplorerUrl(txHash),
  };
}
