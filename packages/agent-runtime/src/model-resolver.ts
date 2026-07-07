import { prisma } from "@immortal/db";
import {
  decryptSecret,
  encryptSecret,
  isLegacyHashedApiKey,
} from "@immortal/shared";

export { encryptSecret, decryptSecret };

export interface ResolvedModel {
  provider: string;
  model: string;
  apiKey: string;
  temperature: number;
  maxTokens: number;
}

export const DEFAULT_OPENAI_MODEL = "gpt-5.4-mini";
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";

type ModelConfigRow = {
  provider: string;
  model: string | null;
  encryptedApiKey: string | null;
  temperature: number;
  maxTokens: number;
};

export function getPlatformOpenAiKey(): string | undefined {
  return process.env.OPENAI_API_KEY;
}

export function getPlatformGroqKey(): string | undefined {
  return process.env.GROQ_API_KEY;
}

function resolveModelForProvider(
  provider: string,
  model: string,
  temperature: number,
  maxTokens: number,
  encryptedApiKey?: string | null,
): ResolvedModel | null {
  if (encryptedApiKey && !isLegacyHashedApiKey(encryptedApiKey)) {
    try {
      return {
        provider,
        model,
        apiKey: decryptSecret(encryptedApiKey),
        temperature,
        maxTokens,
      };
    } catch {
      /* fall through to platform key */
    }
  }

  if (provider === "groq") {
    const apiKey = getPlatformGroqKey();
    if (apiKey) {
      return { provider: "groq", model, apiKey, temperature, maxTokens };
    }
    return null;
  }

  if (provider === "openai") {
    const apiKey = getPlatformOpenAiKey();
    if (apiKey) {
      return { provider: "openai", model, apiKey, temperature, maxTokens };
    }
    return null;
  }

  return null;
}

function resolveFromCreatorConfig(
  config: ModelConfigRow,
): ResolvedModel | null {
  if (!config.model?.trim()) return null;

  const temperature = config.temperature ?? 0.7;
  const maxTokens = Math.min(config.maxTokens ?? 4096, 4096);
  const model = config.model.trim();

  return resolveModelForProvider(
    config.provider,
    model,
    temperature,
    maxTokens,
    config.encryptedApiKey,
  );
}

function resolveFromPlatformKeys(
  config: ModelConfigRow | null,
): ResolvedModel | null {
  const groqKey = getPlatformGroqKey();
  const openaiKey = getPlatformOpenAiKey();
  const temperature = config?.temperature ?? 0.7;
  const maxTokens = Math.min(config?.maxTokens ?? 4096, 4096);

  // Honor dashboard provider when falling back from a partial/invalid config row.
  if (config?.provider === "openai" && openaiKey) {
    return {
      provider: "openai",
      model: config.model?.trim() || DEFAULT_OPENAI_MODEL,
      apiKey: openaiKey,
      temperature,
      maxTokens,
    };
  }

  if (config?.provider === "groq" && groqKey) {
    return {
      provider: "groq",
      model: config.model?.trim() || DEFAULT_GROQ_MODEL,
      apiKey: groqKey,
      temperature,
      maxTokens,
    };
  }

  if (groqKey) {
    const model =
      config?.provider === "groq" && config.model
        ? config.model
        : DEFAULT_GROQ_MODEL;
    return {
      provider: "groq",
      model,
      apiKey: groqKey,
      temperature,
      maxTokens,
    };
  }

  if (openaiKey) {
    return {
      provider: "openai",
      model: config?.model ?? DEFAULT_OPENAI_MODEL,
      apiKey: openaiKey,
      temperature,
      maxTokens,
    };
  }

  return null;
}

export async function resolveCreatorModel(
  creatorId: string,
): Promise<ResolvedModel | null> {
  const config =
    (await prisma.modelConfig.findFirst({
      where: { creatorId, isDefault: true },
    })) ??
    (await prisma.modelConfig.findFirst({
      where: { creatorId },
      orderBy: { updatedAt: "desc" },
    }));

  if (!config) {
    return resolveFromPlatformKeys(null);
  }

  // Dashboard default (Settings → Models) wins over platform Groq preference.
  const fromDashboard = resolveFromCreatorConfig(config);
  if (fromDashboard) {
    return fromDashboard;
  }

  return resolveFromPlatformKeys(config);
}

/** Alternate provider when the primary hits rate limits (OpenAI → Groq only). */
export function resolveFallbackModel(
  primary: ResolvedModel,
): ResolvedModel | null {
  if (primary.provider === "openai") {
    const groqKey = getPlatformGroqKey();
    if (!groqKey) return null;
    return {
      provider: "groq",
      model: DEFAULT_GROQ_MODEL,
      apiKey: groqKey,
      temperature: primary.temperature,
      maxTokens: primary.maxTokens,
    };
  }

  // Groq (or other) primary: do not fall back to OpenAI — exhausted OpenAI keys
  // cause misleading 429 errors while dashboard chat still works on Groq.
  return null;
}

export function hasAiConfigured(): boolean {
  return Boolean(getPlatformOpenAiKey() || getPlatformGroqKey());
}
