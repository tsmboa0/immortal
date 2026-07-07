export type CapabilityCategory = "module" | "skill";

export interface AgentCapabilityDef {
  key: string;
  label: string;
  description: string;
  category: CapabilityCategory;
  /** Skill markdown filename when category === "skill". */
  skillFile?: string;
  /** Default for newly deployed agents. */
  defaultOn: boolean;
}

/** Core modules gate tool access; skills gate read_skill for bundled markdown. */
export const AGENT_CAPABILITY_REGISTRY: AgentCapabilityDef[] = [
  {
    key: "research",
    label: "Research",
    description: "Web and ecosystem scanning",
    category: "module",
    defaultOn: true,
  },
  {
    key: "marketplace",
    label: "Marketplace",
    description: "x402 skill purchases",
    category: "module",
    defaultOn: true,
  },
  {
    key: "trader",
    label: "Trader",
    description: "DEX quotes, swaps, and on-chain signing",
    category: "module",
    defaultOn: false,
  },
  {
    key: "workforce",
    label: "Human workforce",
    description: "Rent-a-Human bounties",
    category: "module",
    defaultOn: true,
  },
  {
    key: "skill_casper_trade",
    label: "CSPR.trade",
    description: "DEX procedures — read before swaps",
    category: "skill",
    skillFile: "casper-trade.md",
    defaultOn: false,
  },
  {
    key: "skill_casper_defi_strategies",
    label: "DeFi strategies",
    description: "sCSPR allocation, LP, and yield scanning workflows",
    category: "skill",
    skillFile: "casper-defi-strategies.md",
    defaultOn: true,
  },
  {
    key: "skill_wise_lending",
    label: "Wise Lending",
    description: "Liquid staking and sCSPR procedures",
    category: "skill",
    skillFile: "wise-lending.md",
    defaultOn: true,
  },
  {
    key: "skill_casper_rwa_intel",
    label: "RWA intel",
    description: "Real-world asset monitoring on Casper",
    category: "skill",
    skillFile: "casper-rwa-intel.md",
    defaultOn: false,
  },
  {
    key: "skill_ecosystem_news",
    label: "Ecosystem news",
    description: "RSS/news monitoring workflows",
    category: "skill",
    skillFile: "ecosystem-news.md",
    defaultOn: false,
  },
  {
    key: "skill_web_research",
    label: "Web research",
    description: "Structured research and triangulation",
    category: "skill",
    skillFile: "web-research.md",
    defaultOn: false,
  },
  {
    key: "skill_social_media",
    label: "Social media",
    description: "Community posting guidelines",
    category: "skill",
    skillFile: "social-media.md",
    defaultOn: false,
  },
  {
    key: "skill_casper_cloud",
    label: "CSPR.cloud API",
    description: "Indexed chain data and streaming API",
    category: "skill",
    skillFile: "casper-cloud.md",
    defaultOn: false,
  },
  {
    key: "skill_casper_deploy",
    label: "Casper deploy",
    description: "Contract deploy and registry flows",
    category: "skill",
    skillFile: "casper-deploy.md",
    defaultOn: false,
  },
  {
    key: "skill_odra",
    label: "Odra",
    description: "Odra smart-contract framework",
    category: "skill",
    skillFile: "odra.md",
    defaultOn: false,
  },
  {
    key: "skill_casper_docs",
    label: "Casper docs",
    description: "General Casper documentation pointers",
    category: "skill",
    skillFile: "casper-docs.md",
    defaultOn: false,
  },
  {
    key: "skill_casper_delta",
    label: "Casper Delta",
    description: "WCSPR perpetual long/short on testnet",
    category: "skill",
    skillFile: "casper-delta.md",
    defaultOn: true,
  },
  {
    key: "skill_cspr_guru",
    label: "CSPR.guru",
    description: "Prediction market betting workflows",
    category: "skill",
    skillFile: "cspr-guru-predictions.md",
    defaultOn: true,
  },
];

export const MODULE_CAPABILITIES = AGENT_CAPABILITY_REGISTRY.filter(
  (c) => c.category === "module",
);

export const SKILL_CAPABILITIES = AGENT_CAPABILITY_REGISTRY.filter(
  (c) => c.category === "skill",
);

const REGISTRY_BY_KEY = new Map(
  AGENT_CAPABILITY_REGISTRY.map((c) => [c.key, c]),
);

const SKILL_FILE_TO_KEY = new Map(
  SKILL_CAPABILITIES.filter((c) => c.skillFile).map((c) => [c.skillFile!, c.key]),
);

export function getCapabilityDef(key: string): AgentCapabilityDef | undefined {
  return REGISTRY_BY_KEY.get(key);
}

export function defaultCapabilitiesForDeploy(): Record<string, boolean> {
  const caps: Record<string, boolean> = {};
  for (const def of AGENT_CAPABILITY_REGISTRY) {
    caps[def.key] = def.defaultOn;
  }
  return caps;
}

export function isCapabilityEnabled(
  capabilities: Record<string, boolean> | null | undefined,
  key: string,
): boolean {
  const def = getCapabilityDef(key);
  const stored = capabilities?.[key];
  if (stored === true) return true;
  if (stored === false) return false;
  return def?.defaultOn ?? false;
}

export function skillCapabilityKeyForPath(relativePath: string): string | undefined {
  const normalized = relativePath.replace(/^\/+/, "").split("/").pop() ?? relativePath;
  return SKILL_FILE_TO_KEY.get(normalized);
}

export function isSkillPathEnabled(
  capabilities: Record<string, boolean> | null | undefined,
  relativePath: string,
): boolean {
  const key = skillCapabilityKeyForPath(relativePath);
  if (!key) return true;
  return isCapabilityEnabled(capabilities, key);
}

export function getEnabledCapabilityLabels(
  capabilities: Record<string, boolean> | null | undefined,
): string[] {
  return AGENT_CAPABILITY_REGISTRY.filter((c) =>
    isCapabilityEnabled(capabilities, c.key),
  ).map((c) => c.label);
}
