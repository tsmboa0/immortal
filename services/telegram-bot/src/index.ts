import { Bot } from "grammy";
import { prisma } from "@immortal/db";
import {
  clearSessionHistory,
  findLinkedCreator,
  formatAgentList,
  getSessionAgent,
  getSessionAgentId,
  handleOperatorMessage,
  resolveAgentSelection,
  setSessionAgent,
} from "./operator-chat";

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error("TELEGRAM_BOT_TOKEN required");
  process.exit(1);
}

const bot = new Bot(token);

bot.command("start", async (ctx) => {
  const payload = ctx.match;
  if (!payload || typeof payload !== "string") {
    await ctx.reply(
      [
        "Welcome to Immortal.",
        "",
        "Link your account from the dashboard (Link Telegram), then message me here to talk to your agent.",
        "",
        "Commands: /status · /agent · /balance · /pause · /resume · /clear · /help",
      ].join("\n"),
    );
    return;
  }

  const linkToken = await prisma.telegramLinkToken.findUnique({
    where: { token: payload },
  });

  if (!linkToken || linkToken.used || linkToken.expiresAt < new Date()) {
    await ctx.reply("This link expired. Generate a new one from the Immortal dashboard.");
    return;
  }

  await prisma.creator.update({
    where: { id: linkToken.creatorId },
    data: {
      telegramChatId: String(ctx.chat.id),
      telegramUsername: ctx.from?.username ?? null,
    },
  });

  await prisma.telegramLinkToken.update({
    where: { id: linkToken.id },
    data: { used: true },
  });

  const creator = await prisma.creator.findUnique({
    where: { id: linkToken.creatorId },
    include: { agents: { orderBy: { createdAt: "asc" } } },
  });
  const defaultAgent = creator?.agents[0];
  if (defaultAgent) {
    setSessionAgent(String(ctx.chat.id), defaultAgent.id);
  }

  await ctx.reply(
    [
      "Telegram linked.",
      defaultAgent
        ? `Chatting with ${defaultAgent.name} by default — use /agent to switch.`
        : "Deploy an agent from the dashboard, then message me here.",
      "",
      "You can ask about status, give swap/LP instructions, browse the x402 marketplace, and more.",
    ].join("\n"),
  );
});

bot.command("help", async (ctx) => {
  await ctx.reply(
    [
      "Immortal operator chat",
      "",
      "Send any message to talk to your agent (same tools as dashboard operator chat).",
      "",
      "/agent — list agents or switch: /agent <id or name>",
      "/status — agent status",
      "/balance — credits and wallet",
      "/pause · /resume — control autonomous cycles",
      "/clear — reset chat history",
      "/approve <id> — approve a pending action",
    ].join("\n"),
  );
});

bot.command("agent", async (ctx) => {
  const chatId = String(ctx.chat.id);
  const creator = await findLinkedCreator(chatId);
  if (!creator) {
    await ctx.reply("Account not linked. Use the dashboard Link Telegram button.");
    return;
  }
  if (creator.agents.length === 0) {
    await ctx.reply("No agents deployed.");
    return;
  }

  const query = typeof ctx.match === "string" ? ctx.match.trim() : "";
  if (!query) {
    const selectedId = getSessionAgentId(chatId, creator.agents);
    await ctx.reply(
      [
        "Your agents (→ = active chat):",
        "",
        await formatAgentList(creator.agents, selectedId),
        "",
        "Switch: /agent <id or name>",
      ].join("\n"),
    );
    return;
  }

  const { agent, error } = await resolveAgentSelection(chatId, creator.agents, query);
  if (error) {
    await ctx.reply(error);
    return;
  }
  if (agent) {
    await ctx.reply(`Now chatting with ${agent.name} (${agent.domain}, ${agent.status}).`);
  }
});

bot.command("clear", async (ctx) => {
  const chatId = String(ctx.chat.id);
  const creator = await findLinkedCreator(chatId);
  if (!creator) {
    await ctx.reply("Account not linked.");
    return;
  }
  clearSessionHistory(chatId);
  const agent = getSessionAgent(chatId, creator.agents);
  await ctx.reply(
    agent
      ? `Chat history cleared for ${agent.name}.`
      : "Chat history cleared.",
  );
});

bot.command("status", async (ctx) => {
  const creator = await findLinkedCreator(String(ctx.chat.id));
  if (!creator) {
    await ctx.reply("Account not linked. Use the dashboard Link Telegram button.");
    return;
  }
  const selectedId = getSessionAgentId(String(ctx.chat.id), creator.agents);
  const lines = creator.agents.map(
    (a) => {
      const prefix = a.id === selectedId ? "→ " : "• ";
      return `${prefix}${a.name} (${a.domain}) — ${a.status}, ${a.creditBalance} credits`;
    },
  );
  await ctx.reply(lines.length ? lines.join("\n") : "No agents deployed.");
});

bot.command("pause", async (ctx) => {
  const chatId = String(ctx.chat.id);
  const creator = await findLinkedCreator(chatId);
  if (!creator) {
    await ctx.reply("Account not linked.");
    return;
  }
  const agent = getSessionAgent(chatId, creator.agents);
  if (!agent || agent.status !== "ACTIVE") {
    await ctx.reply("No active agent to pause.");
    return;
  }
  await prisma.agent.update({
    where: { id: agent.id },
    data: { status: "PAUSED" },
  });
  await ctx.reply(`Paused ${agent.name}.`);
});

bot.command("resume", async (ctx) => {
  const chatId = String(ctx.chat.id);
  const creator = await findLinkedCreator(chatId);
  if (!creator) {
    await ctx.reply("Account not linked.");
    return;
  }
  const agent = getSessionAgent(chatId, creator.agents);
  if (!agent || agent.status !== "PAUSED") {
    await ctx.reply("No paused agent to resume.");
    return;
  }
  await prisma.agent.update({
    where: { id: agent.id },
    data: { status: "ACTIVE", nextCycleAt: new Date() },
  });
  await ctx.reply(`Resumed ${agent.name}.`);
});

bot.command("balance", async (ctx) => {
  const chatId = String(ctx.chat.id);
  const creator = await findLinkedCreator(chatId);
  if (!creator) {
    await ctx.reply("Account not linked.");
    return;
  }
  const agent = getSessionAgent(chatId, creator.agents);
  if (!agent) {
    await ctx.reply("No agents.");
    return;
  }
  await ctx.reply(`${agent.name}: ${agent.creditBalance} credits\nWallet: ${agent.operatingPublicKey}`);
});

bot.command("approve", async (ctx) => {
  const eventId = typeof ctx.match === "string" ? ctx.match.trim() : "";
  if (!eventId) {
    await ctx.reply("Usage: /approve <approvalId>");
    return;
  }

  const approval = await prisma.approvalQueue.findUnique({
    where: { id: eventId },
    include: { agent: { include: { creator: true } } },
  });

  if (!approval || approval.agent.creator.telegramChatId !== String(ctx.chat.id)) {
    await ctx.reply("Approval not found.");
    return;
  }

  await prisma.approvalQueue.update({
    where: { id: eventId },
    data: { status: "APPROVED", resolvedAt: null },
  });

  await ctx.reply(`Approved: ${approval.summary}`);
});

bot.on("message:text", async (ctx) => {
  const text = ctx.message.text.trim();
  if (!text || text.startsWith("/")) return;
  try {
    await handleOperatorMessage(ctx, text);
  } catch (error) {
    console.error("[telegram] operator message failed:", error);
    await ctx.reply("Something went wrong — please try again in a moment.");
  }
});

export async function notifyCreator(
  chatId: string,
  message: string,
): Promise<void> {
  await bot.api.sendMessage(chatId, message);
}

bot.catch(async (err) => {
  console.error("[telegram] unhandled update error:", err.error);
  try {
    await err.ctx.reply("Something went wrong — please try again in a moment.");
  } catch {
    /* reply may fail if chat is gone */
  }
});

bot.start();
console.log("Immortal Telegram bot running");
