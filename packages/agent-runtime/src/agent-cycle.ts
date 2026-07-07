import {
  AIMessage,
  HumanMessage,
  type BaseMessage,
} from "@langchain/core/messages";
import { prisma, type Agent } from "@immortal/db";
import {
  scanOpportunities,
  type Opportunity,
} from "@immortal/opportunity-engine";
import {
  buildAgentTools,
  buildOperatorChatTools,
  compactToolResult,
  ensureAgentSkills,
  extractTxHash,
  fetchAgentPortfolio,
  fetchTreasurySnapshotCspr,
  getCasperExplorerTxUrl,
  runOpportunityScan,
  stringifyCompactResult,
  treasurySnapshotPayload,
  type AgentToolContext,
  type ToolCallLogger,
} from "@immortal/agent-tools";
import { resolveCreatorModel, type ResolvedModel } from "./model-resolver";
import { createChatModel, invokeWithModelFallback } from "./llm";
import { decryptAgentSecretKey } from "./agent-crypto";
import { signAndSubmitDeploy } from "./casper-sign";
import {
  markActionFromToolResult,
  runDeterministicActionFallback,
  shouldEnforceAction,
} from "./cycle-action-policy";
import { buildDefiCyclePlan } from "./defi-cycle-policy";
import {
  OPERATOR_CHAT_HISTORY_TURNS,
  OPERATOR_CHAT_MAX_STEPS,
} from "@immortal/agent-tools";
import {
  buildActionEnforcementMessage,
  buildAutonomousSystemPrompt,
  buildCycleUserMessage,
} from "./system-prompts";
import {
  logAgentError,
  logAgentLlmPass,
  logAgentPhase,
  logAgentToolCall,
} from "./cycle-logger";
import { invokeReactAgent } from "./react-agent-invoke";

const MAX_TOOL_STEPS = 8;

/** Persist only meaningful events — read-only tools log to stdout only. */
function shouldPersistToolEvent(
  toolName: string,
  meta?: { eventType?: string },
  txHash?: string,
): boolean {
  if (txHash) return true;
  if (meta?.eventType === "ACTION_EXECUTED") return true;
  if (meta?.eventType === "SKILL_ACQUIRED") return true;
  if (meta?.eventType === "OPPORTUNITY_FOUND" && toolName === "scan_opportunities") {
    return true;
  }
  if (
    toolName === "purchase_capability" ||
    toolName === "post_bounty" ||
    toolName === "deterministic_rebalance"
  ) {
    return true;
  }
  return false;
}

export interface CycleResult {
  summary: string;
  toolCallCount: number;
  actionTaken: boolean;
}

function extractSummary(messages: BaseMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg instanceof AIMessage && typeof msg.content === "string" && msg.content.trim()) {
      return msg.content.trim();
    }
  }
  return "Cycle complete — no summary from model";
}

function countToolCalls(messages: BaseMessage[]): number {
  let n = 0;
  for (const msg of messages) {
    if ("tool_calls" in msg && Array.isArray(msg.tool_calls)) {
      n += msg.tool_calls.length;
    }
  }
  return n;
}

export async function runLangGraphCycle(
  agent: Agent,
): Promise<CycleResult> {
  const modelConfig = await resolveCreatorModel(agent.creatorId);
  if (!modelConfig) {
    throw new Error(
      "AI model not configured — add a default model in Settings or set GROQ_API_KEY / OPENAI_API_KEY on the worker",
    );
  }
  const resolvedModel: ResolvedModel = {
    ...modelConfig,
    maxTokens: Math.min(modelConfig.maxTokens, 1024),
  };

  const secretKeyPem = decryptAgentSecretKey(agent.encryptedSecretKey);
  const actionState = { actionTaken: false };

  await ensureAgentSkills(agent.skillsPath);

  const toolCtx: AgentToolContext = {
    agentId: agent.id,
    domain: agent.domain,
    mission: agent.mission,
    operatingPublicKey: agent.operatingPublicKey,
    skillsPath: agent.skillsPath,
    capabilities: (agent.capabilities as Record<string, boolean>) ?? {},
    spendCapPerActionMotes: agent.spendCapPerAction,
    operatingReserveMotes: agent.operatingReserveMotes,
    mode: agent.mode,
    session: { skillCache: {} },
    agentSecretKeyPem: secretKeyPem,
    signAndSubmit: async (unsignedDeployJson) => {
      const { txHash, result } = await signAndSubmitDeploy({
        secretKeyPem,
        unsignedDeployJson,
      });
      return { txHash, result };
    },
  };

  const baseToolCallLogger: ToolCallLogger = async (
    toolName,
    args,
    resultPreview,
    meta,
  ) => {
    const txHash =
      meta?.txHash ??
      extractTxHash(resultPreview);
    const eventType =
      meta?.eventType ?? (txHash ? "ACTION_EXECUTED" : "OPPORTUNITY_FOUND");
    const summary =
      meta?.summary ??
      (txHash
        ? `${toolName} — tx ${txHash.slice(0, 8)}…`
        : `Tool: ${toolName}`);

    markActionFromToolResult(toolName, resultPreview, meta, actionState);

    logAgentToolCall(
      agent.name,
      agent.id,
      toolName,
      args,
      resultPreview,
      meta,
    );

    if (!shouldPersistToolEvent(toolName, meta, txHash)) {
      return;
    }

    let treasuryPayload: Record<string, unknown> = {};
    if (txHash) {
      try {
        treasuryPayload = treasurySnapshotPayload(
          await fetchTreasurySnapshotCspr(agent.operatingPublicKey),
        );
      } catch {
        /* optional */
      }
    }

    await prisma.agentEvent.create({
      data: {
        agentId: agent.id,
        type: eventType,
        summary,
        txHash: txHash ?? undefined,
        payload: {
          tool: toolName,
          args: JSON.parse(JSON.stringify(args)) as object,
          resultPreview,
          ...(txHash
            ? { explorerUrl: getCasperExplorerTxUrl(txHash) }
            : {}),
          ...treasuryPayload,
        } as object,
      },
    });
  };

  let totalToolCalls = 0;
  const summaries: string[] = [];

  let preCycleOpportunities: Opportunity[] = [];
  let defiCyclePlan: Awaited<ReturnType<typeof buildDefiCyclePlan>> = null;
  try {
    logAgentPhase(agent.name, agent.id, "scan:pre-cycle start");
    preCycleOpportunities = await scanOpportunities({
      agentId: agent.id,
      domain: agent.domain,
      mission: agent.mission,
      operatingPublicKey: agent.operatingPublicKey,
    });

    if (agent.domain === "DEFI") {
      defiCyclePlan = await buildDefiCyclePlan(agent, preCycleOpportunities);
      if (defiCyclePlan) {
        preCycleOpportunities = defiCyclePlan.reorderedOpportunities;
        logAgentPhase(agent.name, agent.id, "defi:cycle-plan", {
          preferred: defiCyclePlan.preferredAction,
          scsprSharePct: defiCyclePlan.scsprSharePct,
        });
      }
    }

    logAgentPhase(agent.name, agent.id, "scan:pre-cycle done", {
      count: preCycleOpportunities.length,
      top: preCycleOpportunities.slice(0, 3).map((o) => o.title),
    });

    for (const opp of preCycleOpportunities.slice(0, 3)) {
      await prisma.agentEvent.create({
        data: {
          agentId: agent.id,
          type: "OPPORTUNITY_FOUND",
          summary: opp.title,
          payload: {
            source: opp.source,
            description: opp.description,
            confidence: opp.confidence,
            scanner: "opportunity-engine",
            ...(opp.payload ?? {}),
          } as object,
        },
      });
    }
  } catch (scanError) {
    logAgentError(agent.name, agent.id, "pre-cycle scan failed", scanError);
  }

  const preCycleScanDone = preCycleOpportunities.length > 0;
  const tools = buildAgentTools(toolCtx, baseToolCallLogger, {
    preCycleScanDone,
  });

  async function invokePass(userMessage: string) {
    return invokeWithModelFallback({
      primary: resolvedModel,
      onModelSwitch: (from, to, reason) => {
        logAgentPhase(agent.name, agent.id, "llm:fallback", {
          from: `${from.provider}/${from.model}`,
          to: `${to.provider}/${to.model}`,
          reason:
            reason instanceof Error ? reason.message.slice(0, 160) : String(reason),
        });
      },
      run: async (activeModel) =>
        invokeReactAgent({
          llm: createChatModel(activeModel),
          tools,
          provider: activeModel.provider,
          modelId: activeModel.model,
          systemPrompt: buildAutonomousSystemPrompt(agent, true, {
            preCycleScanDone,
            defiCyclePlan,
          }),
          messages: [new HumanMessage(userMessage)],
          recursionLimit: MAX_TOOL_STEPS,
        }),
    });
  }

  logAgentPhase(agent.name, agent.id, "llm:pass1 start", {
    opportunities: preCycleOpportunities.length,
    defiAction: defiCyclePlan?.preferredAction,
  });

  const first = await invokePass(
    buildCycleUserMessage(agent, preCycleOpportunities, defiCyclePlan),
  );
  const firstMessages = (first.messages ?? []) as BaseMessage[];
  const firstSummary = extractSummary(firstMessages);
  const firstTools = countToolCalls(firstMessages);
  summaries.push(firstSummary);
  totalToolCalls += firstTools;
  logAgentLlmPass(agent.name, agent.id, "pass1", firstTools, firstSummary);

  const enforcement = shouldEnforceAction(agent.mode);
  if (!actionState.actionTaken && enforcement) {
    logAgentPhase(agent.name, agent.id, `llm:pass2 enforcement (${enforcement})`);
    const second = await invokePass(
      buildActionEnforcementMessage(agent, enforcement, defiCyclePlan),
    );
    const secondMessages = (second.messages ?? []) as BaseMessage[];
    const secondSummary = extractSummary(secondMessages);
    const secondTools = countToolCalls(secondMessages);
    summaries.push(secondSummary);
    totalToolCalls += secondTools;
    logAgentLlmPass(agent.name, agent.id, "pass2", secondTools, secondSummary);
  }

  if (
    !actionState.actionTaken &&
    agent.mode.toUpperCase() === "AGGRESSIVE"
  ) {
    logAgentPhase(agent.name, agent.id, "fallback:deterministic-action");
    const fallback = await runDeterministicActionFallback(
      agent,
      baseToolCallLogger,
      defiCyclePlan,
    );
    if (fallback) {
      actionState.actionTaken = true;
      const label =
        defiCyclePlan?.preferredAction === "add_lp"
          ? "LP add"
          : defiCyclePlan?.preferredAction === "snipe"
            ? "memecoin snipe"
            : "CSPR → sCSPR rebalance";
      summaries.push(`Executed automatic ${label} (aggressive fallback).`);
      logAgentPhase(agent.name, agent.id, "fallback:done");
    } else {
      logAgentPhase(agent.name, agent.id, "fallback:skipped");
    }
  }

  logAgentPhase(agent.name, agent.id, "cycle:graph-complete", {
    toolCalls: totalToolCalls,
    actionTaken: actionState.actionTaken,
  });

  return {
    summary: summaries.filter(Boolean).join(" "),
    toolCallCount: totalToolCalls,
    actionTaken: actionState.actionTaken,
  };
}

const MAX_OPERATOR_CHAT_STEPS = OPERATOR_CHAT_MAX_STEPS;

function buildOperatorChatPrompt(
  agent: Agent,
  options: { preloaded: boolean; actionFollowUp: boolean },
): string {
  const lines = [
    `You are ${agent.name}, autonomous ${agent.domain} agent on Casper Testnet.`,
    `Mission: ${agent.mission}`,
    agent.guardrails ? `Guardrails: ${agent.guardrails}` : "",
    `Operating wallet public key: ${agent.operatingPublicKey}`,
    "You sign transactions with this wallet automatically — NEVER ask the operator for a public key, account hash, or wallet address.",
    "NEVER invent or guess wallet addresses (no placeholders like 0x1234…).",
    "Operator chat — interpret informal phrasing; operator commands override mission settings.",
    "Always use attached data and tool results before stating balances, quotes, or tx outcomes.",
  ];

  if (options.actionFollowUp) {
    lines.push(
      "The operator is asking you to execute an action from the prior turn.",
      "Swaps: operator_execute_swap (one call). Add liquidity: operator_execute_add_liquidity (one call).",
      "Marketplace: list_marketplace then purchase_capability(listingId, reason) — x402 WCSPR payment.",
      "For LP sized by WUSDT (or other quote token), pass amount_b instead of amount_a.",
      "Infer token pair, listing id, or amount from the conversation. Do not re-scan portfolio.",
    );
  } else if (options.preloaded) {
    lines.push(
      "Wallet portfolio and opportunities are pre-loaded — do NOT call get_portfolio or scan_opportunities.",
      "Quotes: cspr_trade_get_quote. Execute swap: operator_execute_swap. Execute LP: operator_execute_add_liquidity.",
      "Marketplace: list_marketplace to browse; purchase_capability to buy a listing (requires WCSPR in wallet).",
      "Listing ids: defi-alpha, token-snapshot, ecosystem-research (domain-filtered).",
    );
  } else {
    lines.push(
      "Portfolio: get_portfolio. Opportunities: scan_opportunities.",
      "Quote: cspr_trade_get_quote. Execute swap: operator_execute_swap. Execute LP: operator_execute_add_liquidity.",
      "Marketplace: list_marketplace; purchase_capability for x402 skill purchases.",
    );
  }

  lines.push(
    "After a successful on-chain action or x402 purchase, report tx hash and explorer URL when available. Answer in clear prose.",
  );

  return lines.filter(Boolean).join("\n");
}

/** Skip portfolio/scan preload when the operator is executing a prior suggestion. */
function isOperatorActionFollowUp(
  message: string,
  history: { role: string; content: string }[],
): boolean {
  if (history.length === 0) return false;
  const asksFreshStatus =
    /\b(portfolio|balance|holdings|opportunities|what should|how.*looking|status)\b/i.test(
      message,
    );
  if (asksFreshStatus) return false;
  return /\b(perform|execute|do it|go ahead|make the swap|swap now|submit|yes|okay|ok|buy|purchase|get it)\b/i.test(
    message,
  );
}

async function buildOperatorPreloadContext(
  ctx: AgentToolContext,
): Promise<string> {
  const [portfolio, opportunities] = await Promise.all([
    fetchAgentPortfolio(ctx.operatingPublicKey),
    runOpportunityScan(ctx),
  ]);

  const portfolioJson = stringifyCompactResult(
    compactToolResult("get_portfolio", portfolio),
  );
  const scanJson = stringifyCompactResult(
    compactToolResult("scan_opportunities", {
      count: opportunities.length,
      opportunities: opportunities.slice(0, 3),
    }),
  );

  return [
    `Operating wallet public key: ${ctx.operatingPublicKey}`,
    "Pre-loaded wallet snapshot:",
    portfolioJson,
    "",
    "Pre-loaded opportunities (top 3):",
    scanJson,
  ].join("\n");
}

export type OperatorChatChannel = "dashboard_chat" | "telegram";

function createOperatorToolLogger(
  agentId: string,
  operatingPublicKey: string,
  channel: OperatorChatChannel,
): ToolCallLogger {
  return async (toolName, args, resultPreview, meta) => {
    const txHash = meta?.txHash ?? extractTxHash(resultPreview);

    if (!shouldPersistToolEvent(toolName, meta, txHash)) {
      return;
    }

    let treasuryPayload: Record<string, unknown> = {};
    if (txHash) {
      try {
        treasuryPayload = treasurySnapshotPayload(
          await fetchTreasurySnapshotCspr(operatingPublicKey),
        );
      } catch {
        /* optional */
      }
    }

    await prisma.agentEvent.create({
      data: {
        agentId,
        type: meta?.eventType ?? (txHash ? "ACTION_EXECUTED" : "OPPORTUNITY_FOUND"),
        summary: meta?.summary ?? `Operator chat — ${toolName}`,
        txHash: txHash ?? undefined,
        payload: {
          channel,
          tool: toolName,
          args: JSON.parse(JSON.stringify(args)) as object,
          resultPreview,
          ...(txHash
            ? { explorerUrl: getCasperExplorerTxUrl(txHash) }
            : {}),
          ...treasuryPayload,
        } as object,
      },
    });
  };
}

export async function runOperatorChat(params: {
  agent: Agent;
  message: string;
  history: { role: string; content: string }[];
  channel?: OperatorChatChannel;
}): Promise<string> {
  const modelConfig = await resolveCreatorModel(params.agent.creatorId);
  if (!modelConfig) {
    throw new Error(
      "AI model not configured — add a default model in Settings or set GROQ_API_KEY / OPENAI_API_KEY",
    );
  }

  await ensureAgentSkills(params.agent.skillsPath);

  const channel = params.channel ?? "dashboard_chat";
  const secretKeyPem = decryptAgentSecretKey(params.agent.encryptedSecretKey);
  const toolLogger = createOperatorToolLogger(
    params.agent.id,
    params.agent.operatingPublicKey,
    channel,
  );

  const caps = (params.agent.capabilities as Record<string, boolean>) ?? {};

  const toolCtx: AgentToolContext = {
    agentId: params.agent.id,
    domain: params.agent.domain,
    mission: params.agent.mission,
    operatingPublicKey: params.agent.operatingPublicKey,
    skillsPath: params.agent.skillsPath,
    capabilities: caps,
    spendCapPerActionMotes: params.agent.spendCapPerAction,
    operatingReserveMotes: params.agent.operatingReserveMotes,
    mode: params.agent.mode,
    session: { skillCache: {} },
    agentSecretKeyPem: secretKeyPem,
    signAndSubmit: async (unsignedDeployJson: string) =>
      signAndSubmitDeploy({ secretKeyPem, unsignedDeployJson }),
  };

  const actionFollowUp = isOperatorActionFollowUp(
    params.message,
    params.history,
  );
  const shouldPreload = !actionFollowUp;

  const preloadContext = shouldPreload
    ? await buildOperatorPreloadContext(toolCtx)
    : "";

  const chatTools = buildOperatorChatTools(toolCtx, toolLogger, {
    preloadDone: true,
  });

  const chatModel: ResolvedModel = {
    ...modelConfig,
    temperature: 0.4,
    maxTokens: 1024,
  };

  const trimmedHistory = params.history
    .slice(-OPERATOR_CHAT_HISTORY_TURNS)
    .filter((h, i, arr) => {
      if (i !== arr.length - 1) return true;
      if (h.role !== "user") return true;
      return h.content.trim() !== params.message.trim();
    });

  const historyMessages = trimmedHistory.map((h) =>
    h.role === "user"
      ? new HumanMessage(h.content)
      : new AIMessage(h.content),
  );

  const userParts = [params.message];
  if (preloadContext) {
    userParts.push("", preloadContext);
  }
  const userMessage = userParts.join("\n");

  let result;
  try {
    result = await invokeWithModelFallback({
      primary: chatModel,
      allowFallback: false,
      run: async (activeModel) =>
        invokeReactAgent({
          llm: createChatModel(activeModel),
          tools: chatTools,
          provider: activeModel.provider,
          modelId: activeModel.model,
          systemPrompt: buildOperatorChatPrompt(params.agent, {
            preloaded: shouldPreload,
            actionFollowUp,
          }),
          messages: [...historyMessages, new HumanMessage(userMessage)],
          recursionLimit: MAX_OPERATOR_CHAT_STEPS,
        }),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes("GRAPH_RECURSION_LIMIT") || msg.includes("Recursion limit")) {
      return [
        "I hit the step limit before finishing.",
        actionFollowUp
          ? "Try again with an explicit amount, e.g. “swap 10 CSPR to sCSPR now”."
          : "Try a shorter follow-up like “swap 10 CSPR to sCSPR”.",
      ].join(" ");
    }
    throw error;
  }

  const messages = (result.messages ?? []) as BaseMessage[];
  return extractSummary(messages);
}
