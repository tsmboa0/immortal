import type { AgentDomain } from "@immortal/db";

export type SignAndSubmitFn = (
  unsignedDeployJson: string,
) => Promise<{ txHash: string; result: unknown }>;

export interface AgentToolContext {
  agentId: string;
  domain: AgentDomain;
  mission: string;
  operatingPublicKey: string;
  skillsPath: string | null;
  capabilities: Record<string, boolean>;
  spendCapPerActionMotes: bigint;
  /** Minimum wallet balance kept for gas + ops (not spendable). */
  operatingReserveMotes: bigint;
  mode: string;
  /** Worker-only: signs unsigned deploys with the agent operating wallet. */
  signAndSubmit?: SignAndSubmitFn;
  /** Worker-only: agent PEM for x402 payment authorization signatures. */
  agentSecretKeyPem?: string;
  /** In-memory session for large build_* payloads (not sent back to the LLM). */
  session?: {
    pendingUnsignedDeployJson?: string;
    /** Cached read_skill results for this cycle/chat — avoids duplicate reads. */
    skillCache?: Record<string, unknown>;
  };
}

export type ToolCallLogMeta = {
  txHash?: string;
  eventType?: "OPPORTUNITY_FOUND" | "ACTION_EXECUTED" | "SKILL_ACQUIRED";
  summary?: string;
};

export type ToolCallLogger = (
  toolName: string,
  args: Record<string, unknown>,
  resultPreview: string,
  meta?: ToolCallLogMeta,
) => void | Promise<void>;
