import type { Agent } from "@immortal/db";
import { prisma } from "@immortal/db";
import {
  runOperatorChat,
  resolveCreatorModel,
  isLlmRateLimitError,
  isLlmContextTooLargeError,
} from "@immortal/agent-runtime";
import { OPERATOR_CHAT_HISTORY_TURNS } from "@immortal/agent-tools";
import type { Context } from "grammy";
import {
  formatAgentReplyChunks,
  TELEGRAM_MAX_MESSAGE,
} from "./telegram-format";

type ChatSession = {
  agentId: string;
  history: ChatTurn[];
};

const sessions = new Map<string, ChatSession>();
const chatLocks = new Set<string>();

type ChatTurn = { role: "user" | "assistant"; content: string };

function sessionKey(chatId: string): string {
  return chatId;
}

function pickDefaultAgent(agents: Agent[]): Agent | undefined {
  const active = agents.filter((a) => a.status === "ACTIVE");
  if (active.length === 1) return active[0];
  if (active.length > 1) return active[0];
  return agents[0];
}

export async function findLinkedCreator(chatId: string) {
  return prisma.creator.findUnique({
    where: { telegramChatId: chatId },
    include: { agents: { orderBy: { createdAt: "asc" } } },
  });
}

export function getSessionAgentId(chatId: string, agents: Agent[]): string | null {
  const session = sessions.get(sessionKey(chatId));
  if (session && agents.some((a) => a.id === session.agentId)) {
    return session.agentId;
  }
  return pickDefaultAgent(agents)?.id ?? null;
}

export function getSessionAgent(chatId: string, agents: Agent[]): Agent | null {
  const agentId = getSessionAgentId(chatId, agents);
  return agents.find((a) => a.id === agentId) ?? null;
}

export function setSessionAgent(chatId: string, agentId: string) {
  const existing = sessions.get(sessionKey(chatId));
  sessions.set(sessionKey(chatId), {
    agentId,
    history: existing?.agentId === agentId ? existing.history : [],
  });
}

export function clearSessionHistory(chatId: string) {
  const session = sessions.get(sessionKey(chatId));
  if (session) session.history = [];
}

function appendHistory(chatId: string, agentId: string, user: string, assistant: string) {
  const key = sessionKey(chatId);
  const existing = sessions.get(key);
  const history = existing?.agentId === agentId ? [...existing.history] : [];
  history.push({ role: "user", content: user }, { role: "assistant", content: assistant });
  sessions.set(key, {
    agentId,
    history: history.slice(-OPERATOR_CHAT_HISTORY_TURNS * 2),
  });
}

export async function formatAgentList(agents: Agent[], selectedId: string | null): Promise<string> {
  return agents
    .map((a) => {
      const marker = a.id === selectedId ? "→ " : "• ";
      return `${marker}${a.name} (${a.domain}) — ${a.status}\n  id: ${a.id}`;
    })
    .join("\n");
}

export async function resolveAgentSelection(
  chatId: string,
  agents: Agent[],
  query: string,
): Promise<{ agent: Agent | null; error?: string }> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { agent: getSessionAgent(chatId, agents) };
  }

  const byId = agents.find((a) => a.id === trimmed || a.id.startsWith(trimmed));
  if (byId) {
    setSessionAgent(chatId, byId.id);
    return { agent: byId };
  }

  const lower = trimmed.toLowerCase();
  const byName = agents.filter((a) => a.name.toLowerCase().includes(lower));
  if (byName.length === 1) {
    setSessionAgent(chatId, byName[0].id);
    return { agent: byName[0] };
  }
  if (byName.length > 1) {
    return {
      agent: null,
      error: `Multiple agents match "${trimmed}". Use /agent <full id>.\n\n${await formatAgentList(agents, getSessionAgentId(chatId, agents))}`,
    };
  }

  return {
    agent: null,
    error: `No agent matches "${trimmed}".\n\n${await formatAgentList(agents, getSessionAgentId(chatId, agents))}`,
  };
}

async function sendLongReply(ctx: Context, text: string) {
  const chunks = formatAgentReplyChunks(text);

  for (const html of chunks) {
    try {
      await ctx.reply(html, { parse_mode: "HTML" });
    } catch {
      // Fallback if Telegram rejects HTML (malformed entity, etc.)
      const plain = html
        .replace(/<a href="[^"]*">([^<]*)<\/a>/g, "$1")
        .replace(/<\/?b>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">");
      if (plain.length <= TELEGRAM_MAX_MESSAGE) {
        await ctx.reply(plain);
      } else {
        let remaining = plain;
        while (remaining.length > 0) {
          await ctx.reply(remaining.slice(0, TELEGRAM_MAX_MESSAGE));
          remaining = remaining.slice(TELEGRAM_MAX_MESSAGE);
        }
      }
    }
  }
}

export async function handleOperatorMessage(ctx: Context, message: string): Promise<void> {
  const chatId = String(ctx.chat?.id);
  if (chatLocks.has(chatId)) {
    await ctx.reply("Still working on your last message — one at a time, please.");
    return;
  }

  const creator = await findLinkedCreator(chatId);
  if (!creator) {
    await ctx.reply("Account not linked. Use the dashboard Link Telegram button first.");
    return;
  }

  if (creator.agents.length === 0) {
    await ctx.reply("No agents deployed yet. Deploy one from the Immortal dashboard.");
    return;
  }

  const agent = getSessionAgent(chatId, creator.agents);
  if (!agent) {
    await ctx.reply(
      `Pick an agent first:\n\n${await formatAgentList(creator.agents, null)}\n\nUsage: /agent <id or name>`,
    );
    return;
  }

  const model = await resolveCreatorModel(creator.id);
  if (!model) {
    await ctx.reply(
      "AI model not configured — add a default model in Settings or set GROQ_API_KEY / OPENAI_API_KEY on the server.",
    );
    return;
  }

  const session = sessions.get(sessionKey(chatId));
  const history =
    session?.agentId === agent.id
      ? session.history.map((h) => ({ role: h.role, content: h.content }))
      : [];

  chatLocks.add(chatId);
  try {
    await ctx.replyWithChatAction("typing");
    console.log(
      `[telegram:chat] model=${model.provider}/${model.model} agent=${agent.name}`,
    );

    let reply: string;
    try {
      reply = await runOperatorChat({
        agent,
        message,
        history,
        channel: "telegram",
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Chat failed";
      if (isLlmRateLimitError(error)) {
        await ctx.reply(
          `Rate limited on ${model.provider}/${model.model} — wait a moment and try again.`,
        );
        return;
      }
      if (isLlmContextTooLargeError(error)) {
        clearSessionHistory(chatId);
        await ctx.reply("Context too large — history cleared. Try a shorter message.");
        return;
      }
      await ctx.reply(errorMessage);
      return;
    }

    appendHistory(chatId, agent.id, message, reply);

    try {
      await prisma.agentEvent.create({
        data: {
          agentId: agent.id,
          type: "ACTION_EXECUTED",
          summary: `Operator chat (Telegram): "${message.slice(0, 80)}${message.length > 80 ? "…" : ""}"`,
          payload: {
            channel: "telegram",
            replyPreview: reply.slice(0, 120),
          },
        },
      });
    } catch (error) {
      console.error("[telegram] failed to log chat event:", error);
    }

    await sendLongReply(ctx, reply);
  } finally {
    chatLocks.delete(chatId);
  }
}
