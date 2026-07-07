import {
  MODULE_CAPABILITIES,
  isCapabilityEnabled,
  getEnabledCapabilityLabels,
  AGENT_CAPABILITY_REGISTRY,
  SKILL_CAPABILITIES,
  defaultCapabilitiesForDeploy,
  type AgentCapabilityDef,
  type CapabilityCategory,
} from "@immortal/agent-tools/capabilities";

export {
  AGENT_CAPABILITY_REGISTRY,
  MODULE_CAPABILITIES,
  SKILL_CAPABILITIES,
  defaultCapabilitiesForDeploy,
  getEnabledCapabilityLabels,
  isCapabilityEnabled,
  type AgentCapabilityDef,
  type CapabilityCategory,
};

/** @deprecated Use MODULE_CAPABILITIES */
export const AGENT_CAPABILITIES = MODULE_CAPABILITIES;

export type AgentCapabilityKey = string;

export function parseAgentCapabilities(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== "object") return {};
  return raw as Record<string, boolean>;
}

export function getEnabledCapabilities(
  capabilities: Record<string, boolean>,
): { key: string; label: string }[] {
  return MODULE_CAPABILITIES.filter((c) =>
    isCapabilityEnabled(capabilities, c.key),
  ).map((c) => ({ key: c.key, label: c.label }));
}
