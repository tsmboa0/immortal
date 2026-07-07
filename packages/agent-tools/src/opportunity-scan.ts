import { scanOpportunities } from "@immortal/opportunity-engine";
import type { AgentToolContext } from "./types";

export async function runOpportunityScan(ctx: AgentToolContext) {
  return scanOpportunities({
    agentId: ctx.agentId,
    domain: ctx.domain,
    mission: ctx.mission,
    operatingPublicKey: ctx.operatingPublicKey,
  });
}
