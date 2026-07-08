import { tool, type StructuredToolInterface } from "@langchain/core/tools";
import type { z } from "zod";

/** Suffixes gpt-oss / Harmony models append to tool names on Groq. */
export const GROQ_HARMONY_TOOL_SUFFIXES = [
  "<|channel|>commentary",
  "<|channel|>analysis",
  "<|channel|>final",
] as const;

/** Aliases registered with Groq (only commentary seen in production logs). */
const GROQ_HARMONY_REGISTER_SUFFIXES = ["<|channel|>commentary"] as const;

/** Strip Harmony channel tokens from a model-generated tool name. */
export function sanitizeGroqToolCallName(name: string): string {
  let cleaned = name.trim();
  for (const suffix of GROQ_HARMONY_TOOL_SUFFIXES) {
    if (cleaned.endsWith(suffix)) {
      cleaned = cleaned.slice(0, -suffix.length);
    }
  }
  cleaned = cleaned.replace(/<\|channel\|>[^<\s]*/gi, "");
  cleaned = cleaned.replace(/<\|[^|>]+?\|>/g, "");
  return cleaned.trim();
}

export function isGroqHarmonyModel(modelId: string): boolean {
  return /gpt-oss|oss-20b|oss-120b/i.test(modelId);
}

export function shouldExpandGroqHarmonyTools(
  provider: string,
  modelId: string,
): boolean {
  return provider === "groq" && isGroqHarmonyModel(modelId);
}

function cloneToolAlias(
  base: StructuredToolInterface,
  aliasName: string,
): StructuredToolInterface {
  return tool(
    async (args, config) => base.invoke(args, config),
    {
      name: aliasName,
      description: base.description,
      schema: base.schema as z.ZodTypeAny,
    },
  );
}

/**
 * Register Harmony alias tool names so Groq server-side validation accepts
 * gpt-oss outputs like `cspr_trade_get_tokens<|channel|>commentary`.
 */
export function expandToolsForGroqHarmony(
  tools: StructuredToolInterface[],
): StructuredToolInterface[] {
  const names = new Set(tools.map((t) => t.name));
  const aliases: StructuredToolInterface[] = [];

  for (const base of tools) {
    for (const suffix of GROQ_HARMONY_REGISTER_SUFFIXES) {
      const aliasName = `${base.name}${suffix}`;
      if (names.has(aliasName)) continue;
      names.add(aliasName);
      aliases.push(cloneToolAlias(base, aliasName));
    }
  }

  return aliases.length > 0 ? [...tools, ...aliases] : tools;
}

export function isGroqToolUseFailedError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    msg.includes("tool_use_failed") ||
    msg.includes("Tool call validation failed")
  );
}

/** Parse Groq 400 failed_generation payload when tool name validation fails. */
export function parseGroqFailedToolCall(
  error: unknown,
): { name: string; args: Record<string, unknown> } | null {
  const msg = error instanceof Error ? error.message : String(error);
  const escaped = msg.match(
    /"failed_generation"\s*:\s*"(\{[\s\S]*?\})"(?:\s*[,}])/,
  );
  if (escaped?.[1]) {
    try {
      const json = escaped[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\");
      const parsed = JSON.parse(json) as {
        name?: string;
        arguments?: Record<string, unknown>;
      };
      if (parsed.name) {
        return {
          name: sanitizeGroqToolCallName(parsed.name),
          args: parsed.arguments ?? {},
        };
      }
    } catch {
      /* fall through */
    }
  }

  const inline = msg.match(/"name"\s*:\s*"([^"]+)"/);
  if (inline?.[1]) {
    return {
      name: sanitizeGroqToolCallName(inline[1]),
      args: {},
    };
  }

  return null;
}

export function prepareAgentToolsForModel(
  tools: StructuredToolInterface[],
  provider: string,
  modelId: string,
): StructuredToolInterface[] {
  if (!shouldExpandGroqHarmonyTools(provider, modelId)) return tools;
  const expanded = expandToolsForGroqHarmony(tools);
  if (expanded.length > tools.length) {
    console.warn(
      `[groq:harmony] expanded ${tools.length} tools → ${expanded.length} (gpt-oss alias names)`,
    );
  }
  return expanded;
}
