import { createChatModel } from "../packages/agent-runtime/src/llm";
import { HumanMessage } from "@langchain/core/messages";

async function main() {
  const model = createChatModel({
    provider: "groq",
    model: "openai/gpt-oss-20b",
    apiKey: process.env.GROQ_API_KEY!,
    temperature: 0.7,
    maxTokens: 512,
  });
  const r = await model.invoke([new HumanMessage("say hi in 3 words")]);
  console.log("Groq OK:", r.content);
}

main().catch((e) => {
  console.error("Groq fail:", e.message ?? e);
  process.exit(1);
});
