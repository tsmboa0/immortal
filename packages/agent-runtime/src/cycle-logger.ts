/** Structured console logging for autonomous agent cycles (worker stdout). */

function prefix(agentName: string, agentId: string): string {
  return `[agent:${agentName}:${agentId.slice(0, 8)}]`;
}

function detailLine(detail: unknown): string {
  if (detail == null) return "";
  if (typeof detail === "string") return detail;
  try {
    return JSON.stringify(detail);
  } catch {
    return String(detail);
  }
}

export function logAgentPhase(
  agentName: string,
  agentId: string,
  phase: string,
  detail?: unknown,
): void {
  const p = prefix(agentName, agentId);
  const line = detail !== undefined ? `${phase} ${detailLine(detail)}` : phase;
  console.log(`${p} ${line}`);
}

export function logAgentToolCall(
  agentName: string,
  agentId: string,
  toolName: string,
  args: Record<string, unknown>,
  resultPreview: string,
  meta?: { eventType?: string; summary?: string },
): void {
  const p = prefix(agentName, agentId);
  const argsKeys = Object.keys(args).filter((k) => args[k] != null);
  const preview =
    resultPreview.length > 280
      ? `${resultPreview.slice(0, 280)}…`
      : resultPreview;
  console.log(
    `${p} tool:${toolName} args={${argsKeys.join(",")}} → ${preview}`,
  );
  if (meta?.summary) {
    console.log(`${p}   ↳ ${meta.summary}`);
  }
}

export function logAgentError(
  agentName: string,
  agentId: string,
  context: string,
  error: unknown,
): void {
  const p = prefix(agentName, agentId);
  if (error instanceof Error) {
    console.error(`${p} ERROR ${context}: ${error.message}`);
    if (error.stack) {
      console.error(error.stack);
    }
  } else {
    console.error(`${p} ERROR ${context}:`, error);
  }
}

export function logAgentLlmPass(
  agentName: string,
  agentId: string,
  pass: string,
  toolCalls: number,
  summary: string,
): void {
  const p = prefix(agentName, agentId);
  const excerpt =
    summary.length > 320 ? `${summary.slice(0, 320)}…` : summary;
  console.log(
    `${p} llm:${pass} tools=${toolCalls} summary="${excerpt || "(empty)"}"`,
  );
}
