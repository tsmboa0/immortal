import { ChatGroq } from "@langchain/groq";
import { ChatOpenAI } from "@langchain/openai";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import {
  resolveFallbackModel,
  type ResolvedModel,
} from "./model-resolver";

export function createChatModel(config: ResolvedModel): BaseChatModel {
  if (config.provider === "groq") {
    return new ChatGroq({
      model: config.model,
      apiKey: config.apiKey,
      temperature: config.temperature,
      maxTokens: config.maxTokens,
    });
  }

  if (config.provider === "openai") {
    return new ChatOpenAI({
      model: config.model,
      apiKey: config.apiKey,
      temperature: config.temperature,
      maxTokens: config.maxTokens,
    });
  }

  throw new Error(
    `Provider "${config.provider}" is not supported for agent cycles — use OpenAI or Groq`,
  );
}

export function isRetryableModelError(error: unknown): boolean {
  if (isLlmContextTooLargeError(error)) return false;
  return isLlmRateLimitError(error);
}

export function isLlmRateLimitError(error: unknown): boolean {
  if (error == null) return false;
  if (isLlmContextTooLargeError(error)) return false;

  const seen = new Set<unknown>();
  let current: unknown = error;

  while (current != null) {
    if (typeof current !== "object") break;
    if (seen.has(current)) break;
    seen.add(current);

    const err = current as {
      name?: string;
      status?: number;
      code?: string | number;
      message?: string;
      cause?: unknown;
    };

    if (err.name === "RateLimitError" || err.name?.endsWith("RateLimitError")) {
      return true;
    }
    if (err.status === 429 || err.code === 429 || err.code === "429") {
      return true;
    }

    const message = err.message?.toLowerCase() ?? "";
    if (
      message.includes("rate limit") &&
      (message.includes("429") ||
        message.includes("tokens per min") ||
        message.includes("tpm") ||
        message.includes("requests per min"))
    ) {
      return true;
    }

    current = err.cause;
  }

  return false;
}

export function isLlmContextTooLargeError(error: unknown): boolean {
  if (error == null) return false;

  const err = error as { status?: number; message?: string };
  if (err.status === 413) return true;

  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();
  return (
    lower.includes("request too large") ||
    lower.includes("reduce your message size") ||
    lower.includes("context length") ||
    lower.includes("maximum context")
  );
}

export function parseRateLimitRetryMs(error: unknown): number | null {
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();

  // Multi-hour OpenAI quota exhaustion
  if (
    lower.includes("used 100000") ||
    /\d+h\d*m/.test(lower) ||
    /try again in \d+h/i.test(lower)
  ) {
    return null;
  }

  const secMatch = message.match(/try again in ([\d.]+)s/i);
  if (secMatch) {
    const ms = Math.ceil(parseFloat(secMatch[1]!) * 1000) + 1000;
    return Math.min(ms, 90_000);
  }

  // Groq TPM burst — default short backoff
  if (lower.includes("rate limit") && lower.includes("tokens per minute")) {
    return 15_000;
  }

  return 12_000;
}

export function isQuotaExhaustedError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();
  if (lower.includes("used 100000")) return true;
  if (/try again in \d+h/i.test(message)) return true;
  // Short Groq TPM waits (e.g. 25s) are NOT quota exhaustion
  const secMatch = message.match(/try again in ([\d.]+)s/i);
  if (secMatch && parseFloat(secMatch[1]!) <= 120) return false;
  return false;
}

function formatModelLabel(model: ResolvedModel): string {
  return `${model.provider}/${model.model}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function invokeWithModelFallback<T>(params: {
  primary: ResolvedModel;
  run: (model: ResolvedModel) => Promise<T>;
  /** When false, never switch to the alternate provider on failure. */
  allowFallback?: boolean;
  onModelSwitch?: (
    from: ResolvedModel,
    to: ResolvedModel,
    reason: unknown,
  ) => void;
}): Promise<T> {
  const chain = [
    params.primary,
    params.allowFallback === false ? null : resolveFallbackModel(params.primary),
  ].filter((m): m is ResolvedModel => m != null);

  let lastError: unknown;
  let primaryError: unknown;

  for (let i = 0; i < chain.length; i++) {
    const model = chain[i]!;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        return await params.run(model);
      } catch (error) {
        lastError = error;
        if (i === 0) primaryError = error;

        const hasFallback = i < chain.length - 1;

        if (isLlmRateLimitError(error) && attempt < 4) {
          const delay = parseRateLimitRetryMs(error);
          if (delay == null) {
            if (isQuotaExhaustedError(error) && hasFallback) {
              break;
            }
            throw error;
          }
          console.warn(
            `[llm:retry] ${formatModelLabel(model)} rate limited — waiting ${Math.round(delay / 1000)}s (attempt ${attempt + 1}/5)`,
          );
          await sleep(delay);
          continue;
        }

        if (!hasFallback || !isRetryableModelError(error)) {
          throw error;
        }

        const next = chain[i + 1]!;
        params.onModelSwitch?.(model, next, error);
        console.warn(
          `[llm:fallback] ${formatModelLabel(model)} failed (${error instanceof Error ? error.message.slice(0, 120) : error}) → trying ${formatModelLabel(next)}`,
        );
        break;
      }
    }
  }

  if (primaryError && lastError && primaryError !== lastError) {
    const primaryMsg =
      primaryError instanceof Error ? primaryError.message : String(primaryError);
    const fallbackMsg =
      lastError instanceof Error ? lastError.message : String(lastError);
    throw new Error(
      `Primary model (${formatModelLabel(params.primary)}) failed: ${primaryMsg}. Fallback also failed: ${fallbackMsg}`,
    );
  }

  throw lastError;
}
