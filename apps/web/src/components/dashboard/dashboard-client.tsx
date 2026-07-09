"use client";

import { useCallback, useMemo, useState } from "react";
import { Zap } from "lucide-react";
import { useAgentContext, useOptionalAgentContext } from "@/components/agents/agent-context";
import { Button } from "@/components/ui/button";
import { DashboardHeaderStatus } from "@/components/dashboard/dashboard-header-status";
import { AgentMissionHero } from "@/components/dashboard/agent-mission-hero";
import { AgentChatPanel } from "@/components/dashboard/agent-chat-panel";
import {
  AnalyticsRow,
  RecentActivity,
} from "@/components/dashboard/analytics-activity";
import {
  AgentReasoningPanel,
  ExecutionTimeline,
} from "@/components/dashboard/execution-timeline";
import {
  OperationalMetricsRow,
  OutcomeMetricsGrid,
} from "@/components/dashboard/outcome-metrics";
import { OpsCard, SectionDivider } from "@/components/dashboard/ops-ui";
import { AiFuelCard, TreasuryCard } from "@/components/dashboard/treasury-fuel";
import { useAgentOps } from "@/components/dashboard/use-agent-ops";
import { MarketplaceWidget, WorkforceWidget } from "@/components/dashboard/widgets";
import { DashboardTour } from "@/components/tour/dashboard-tour";
import { TelegramLinkBanner } from "@/components/telegram/telegram-link-banner";
import { cn } from "@/lib/utils";

export function DashboardClient() {
  const ctx = useOptionalAgentContext();
  if (!ctx) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-zinc-500">
        Loading dashboard…
      </div>
    );
  }

  return <DashboardClientInner {...ctx} />;
}

function DashboardClientInner({
  creatorId,
  telegramLinked,
  agents,
  selectedAgent,
  selectedAgentId,
  refreshAgents,
  openDeployWizard,
  pendingTour,
  clearPendingTour,
  manualTourRequested,
  clearManualTourRequest,
}: ReturnType<typeof useAgentContext>) {
  const [chatOpen, setChatOpen] = useState(false);

  const { data: ops, loading: opsLoading, refresh: refreshOps } =
    useAgentOps(selectedAgentId);

  const refresh = useCallback(async () => {
    await refreshAgents();
  }, [refreshAgents]);

  const togglePause = async (agentId: string, pause: boolean) => {
    await fetch(`/api/agents/${agentId}/${pause ? "pause" : "resume"}`, {
      method: "POST",
    });
    await refresh();
    await refreshOps();
  };

  const tourPayload = useMemo(() => {
    if (pendingTour) return pendingTour;
    if (manualTourRequested && selectedAgent) {
      return {
        agentName: selectedAgent.name,
        registryTxHash: selectedAgent.registryTxHash,
      };
    }
    return null;
  }, [
    pendingTour,
    manualTourRequested,
    selectedAgent?.id,
    selectedAgent?.name,
    selectedAgent?.registryTxHash,
  ]);

  const showTelegramBanner = agents.length > 0 && !telegramLinked;

  const tourTrigger = pendingTour ? "auto" : manualTourRequested ? "manual" : null;

  const dismissTour = useCallback(() => {
    clearPendingTour();
    clearManualTourRequest();
  }, [clearPendingTour, clearManualTourRequest]);

  return (
    <div
      className={cn(
        "space-y-10 transition-[margin] duration-300",
        chatOpen && "lg:mr-[400px]",
      )}
    >
      {showTelegramBanner && (
        <TelegramLinkBanner
          onLinked={() => {
            void refreshAgents();
          }}
        />
      )}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#F6B317]/70 uppercase">
            AI Operations Center
          </p>
          <h1 className="font-heading text-2xl font-bold text-white md:text-3xl">
            Your autonomous workforce
          </h1>
          <p className="mt-1 max-w-xl text-sm text-zinc-500">
            See what your agent is doing, what it has earned, and whether it
            needs you — in one glance.
          </p>
        </div>
        <DashboardHeaderStatus
          agentId={selectedAgent?.id}
          agentName={selectedAgent?.name}
          ops={ops}
          loading={opsLoading && !ops}
          agentCount={agents.length}
          onCycleQueued={() => refreshOps()}
        />
      </div>

      <DashboardTour
        creatorId={creatorId}
        payload={tourPayload}
        trigger={tourTrigger}
        ready={Boolean(selectedAgent && ops)}
        showTelegramStep={showTelegramBanner}
        onDismiss={dismissTour}
      />

      {agents.length === 0 ? (
        <OpsCard emphasis="hero">
          <div className="py-12 text-center">
            <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-[#F6B317]/10">
              <Zap className="size-8 text-[#FFD970]" />
            </div>
            <h2 className="mt-6 font-heading text-xl font-semibold text-white">
              No agents deployed
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-zinc-500">
              Launch your first autonomous employee. Configure mission,
              domain, and capabilities — then watch it work.
            </p>
            <Button
              onClick={openDeployWizard}
              className="mt-8 h-10 bg-gradient-to-r from-[#FFD970] to-[#F6B317] px-6 text-sm font-semibold text-[#050505] hover:brightness-110"
            >
              Start deploy wizard
            </Button>
          </div>
        </OpsCard>
      ) : (
        selectedAgent && (
          <>
            {opsLoading && !ops ? (
              <div className="space-y-6">
                <div className="h-64 animate-pulse rounded-3xl bg-white/[0.03]" />
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-32 animate-pulse rounded-2xl bg-white/[0.03]"
                    />
                  ))}
                </div>
              </div>
            ) : ops ? (
              <div className="space-y-10">
                <section className="space-y-4">
                  <SectionDivider title="Agent overview" className="flex-1" />
                  <AgentMissionHero
                    ops={ops}
                    onTogglePause={(pause) =>
                      togglePause(selectedAgent.id, pause)
                    }
                  />
                  <OutcomeMetricsGrid ops={ops} />
                  <div className="grid gap-4 lg:grid-cols-2">
                    <TreasuryCard
                      ops={ops}
                      agentId={selectedAgent.id}
                      onWithdrawComplete={refreshOps}
                    />
                    <AiFuelCard ops={ops} />
                  </div>
                </section>

                <section className="space-y-6">
                  <SectionDivider title="Execution" />
                  <div className="grid gap-4 lg:grid-cols-2">
                    <ExecutionTimeline ops={ops} />
                    <AgentReasoningPanel ops={ops} />
                  </div>
                </section>

                <section className="space-y-6">
                  <SectionDivider title="Analytics" />
                  <AnalyticsRow ops={ops} />
                  <OperationalMetricsRow ops={ops} />
                </section>

                <section className="space-y-6">
                  <SectionDivider title="Ecosystem" />
                  <div className="grid gap-4 md:grid-cols-2">
                    <MarketplaceWidget ops={ops} />
                    <WorkforceWidget ops={ops} />
                  </div>
                </section>

                <section className="space-y-6">
                  <SectionDivider title="Recent activity" />
                  <RecentActivity agentId={selectedAgent.id} />
                </section>
              </div>
            ) : null}

            <AgentChatPanel
              agentId={selectedAgent.id}
              agentName={selectedAgent.name}
              profileImageUrl={selectedAgent.profileImageUrl}
              open={chatOpen}
              onToggle={() => setChatOpen((value) => !value)}
            />
          </>
        )
      )}
    </div>
  );
}
