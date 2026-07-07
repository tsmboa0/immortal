import { createReactAgent } from "@langchain/langgraph/prebuilt";
import {
  HumanMessage,
  type BaseMessage,
} from "@langchain/core/messages";
import type { StructuredToolInterface } from "@langchain/core/tools";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import {
  isGroqToolUseFailedError,
  parseGroqFailedToolCall,
  prepareAgentToolsForModel,
} from "./groq-harmony";

export async function invokeReactAgent(params: {
  llm: BaseChatModel;
  tools: StructuredToolInterface[];
  provider: string;
  modelId: string;
  systemPrompt: string;
  messages: BaseMessage[];
  recursionLimit: number;
}): Promise<{ messages: BaseMessage[] }> {
  const tools = prepareAgentToolsForModel(
    params.tools,
    params.provider,
    params.modelId,
  );

  const run = (extraSystem?: string) => {
    const reactAgent = createReactAgent({
      llm: params.llm,
      tools,
      messageModifier: extraSystem
        ? `${params.systemPrompt}\n\n${extraSystem}`
        : params.systemPrompt,
    });

    return reactAgent.invoke(
      { messages: params.messages },
      { recursionLimit: params.recursionLimit },
    );
  };

  try {
    return await run();
  } catch (error) {
    if (!isGroqToolUseFailedError(error)) throw error;

    const failed = parseGroqFailedToolCall(error);
    const hint = failed
      ? `When calling tools use the exact registered name "${failed.name}" — never append <|channel|> tokens.`
      : "When calling tools use exact registered tool names — never append <|channel|> or Harmony tokens.";

    console.warn(
      `[groq:harmony] tool_use_failed — retrying with sanitized hint (${failed?.name ?? "unknown"})`,
    );

    return run(hint);
  }
}
