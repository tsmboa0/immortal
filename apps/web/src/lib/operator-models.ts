/** Curated operator model picker — production model IDs across major providers. */
export const OPERATOR_MODELS = [
  {
    provider: "openai",
    providerLabel: "OpenAI",
    model: "gpt-4o",
    label: "GPT-4o",
    workerSupported: true,
  },
  {
    provider: "openai",
    providerLabel: "OpenAI",
    model: "gpt-5.4-mini",
    label: "GPT-5.4 Mini",
    workerSupported: true,
  },
  {
    provider: "openai",
    providerLabel: "OpenAI",
    model: "gpt-4.1",
    label: "GPT-4.1",
    workerSupported: true,
  },
  {
    provider: "openai",
    providerLabel: "OpenAI",
    model: "o3-mini",
    label: "o3-mini",
    workerSupported: true,
  },
  {
    provider: "groq",
    providerLabel: "Groq",
    model: "openai/gpt-oss-20b",
    label: "GPT-OSS 20B (Groq)",
    workerSupported: true,
  },
  {
    provider: "groq",
    providerLabel: "Groq",
    model: "openai/gpt-oss-120b",
    label: "GPT-OSS 120B (Groq)",
    workerSupported: true,
  },
  {
    provider: "groq",
    providerLabel: "Groq",
    model: "openai/gpt-oss-safeguard-20b",
    label: "GPT-OSS Safeguard 20B (Groq)",
    workerSupported: false,
  },
  {
    provider: "groq",
    providerLabel: "Groq",
    model: "llama-3.3-70b-versatile",
    label: "Llama 3.3 70B",
    workerSupported: true,
  },
  {
    provider: "groq",
    providerLabel: "Groq",
    model: "llama-3.1-8b-instant",
    label: "Llama 3.1 8B Instant",
    workerSupported: true,
  },
  {
    provider: "groq",
    providerLabel: "Groq",
    model: "meta-llama/llama-4-scout-17b-16e-instruct",
    label: "Llama 4 Scout 17B",
    workerSupported: true,
  },
  {
    provider: "groq",
    providerLabel: "Groq",
    model: "qwen/qwen3-32b",
    label: "Qwen3 32B",
    workerSupported: true,
  },
  {
    provider: "groq",
    providerLabel: "Groq",
    model: "qwen/qwen3.6-27b",
    label: "Qwen3.6 27B",
    workerSupported: true,
  },
  {
    provider: "groq",
    providerLabel: "Groq",
    model: "groq/compound",
    label: "Groq Compound",
    workerSupported: true,
  },
  {
    provider: "groq",
    providerLabel: "Groq",
    model: "groq/compound-mini",
    label: "Groq Compound Mini",
    workerSupported: true,
  },
  {
    provider: "groq",
    providerLabel: "Groq",
    model: "meta-llama/llama-prompt-guard-2-22m",
    label: "Llama Prompt Guard 22M",
    workerSupported: false,
  },
  {
    provider: "groq",
    providerLabel: "Groq",
    model: "meta-llama/llama-prompt-guard-2-86m",
    label: "Llama Prompt Guard 86M",
    workerSupported: false,
  },
  {
    provider: "anthropic",
    providerLabel: "Anthropic",
    model: "claude-sonnet-4-20250514",
    label: "Claude Sonnet 4",
    workerSupported: false,
  },
  {
    provider: "anthropic",
    providerLabel: "Anthropic",
    model: "claude-3-5-sonnet-20241022",
    label: "Claude 3.5 Sonnet",
    workerSupported: false,
  },
  {
    provider: "anthropic",
    providerLabel: "Anthropic",
    model: "claude-3-5-haiku-20241022",
    label: "Claude 3.5 Haiku",
    workerSupported: false,
  },
  {
    provider: "anthropic",
    providerLabel: "Anthropic",
    model: "claude-3-opus-20240229",
    label: "Claude 3 Opus",
    workerSupported: false,
  },
  {
    provider: "google",
    providerLabel: "Google",
    model: "gemini-2.0-flash",
    label: "Gemini 2.0 Flash",
    workerSupported: false,
  },
  {
    provider: "google",
    providerLabel: "Google",
    model: "gemini-2.5-pro-preview-03-25",
    label: "Gemini 2.5 Pro",
    workerSupported: false,
  },
  {
    provider: "google",
    providerLabel: "Google",
    model: "gemini-1.5-pro",
    label: "Gemini 1.5 Pro",
    workerSupported: false,
  },
  {
    provider: "google",
    providerLabel: "Google",
    model: "gemini-1.5-flash",
    label: "Gemini 1.5 Flash",
    workerSupported: false,
  },
  {
    provider: "mistral",
    providerLabel: "Mistral",
    model: "mistral-large-latest",
    label: "Mistral Large",
    workerSupported: false,
  },
  {
    provider: "mistral",
    providerLabel: "Mistral",
    model: "mistral-small-latest",
    label: "Mistral Small",
    workerSupported: false,
  },
  {
    provider: "xai",
    providerLabel: "xAI",
    model: "grok-2-latest",
    label: "Grok 2",
    workerSupported: false,
  },
] as const;

export type OperatorModel = (typeof OPERATOR_MODELS)[number];

export function modelOptionId(entry: { provider: string; model: string }) {
  return `${entry.provider}:${entry.model}`;
}

export function findOperatorModel(provider: string, model: string | null) {
  if (!model) return undefined;
  return OPERATOR_MODELS.find(
    (m) => m.provider === provider && m.model === model,
  );
}

export function findOperatorModelById(id: string) {
  const [provider, ...rest] = id.split(":");
  const model = rest.join(":");
  return findOperatorModel(provider, model);
}

export const CUSTOM_MODEL_PROVIDER = "custom";

export const DEFAULT_OPERATOR_MODEL = OPERATOR_MODELS.find(
  (m) => m.provider === "groq" && m.model === "openai/gpt-oss-20b",
)!;

export function customModelId(model: string) {
  return `${CUSTOM_MODEL_PROVIDER}:${model}`;
}

export function isCustomModelId(modelId: string) {
  return modelId.startsWith(`${CUSTOM_MODEL_PROVIDER}:`);
}

export function parseCustomModelId(modelId: string) {
  if (!isCustomModelId(modelId)) return null;
  return modelId.slice(CUSTOM_MODEL_PROVIDER.length + 1);
}
