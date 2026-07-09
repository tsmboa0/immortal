"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type Context,
} from "react";
import { DeployWizard } from "@/components/deploy/deploy-wizard";
import type { DashboardTourPayload } from "@/components/tour/dashboard-tour";

const STORAGE_KEY = "immortal:selectedAgentId";

export interface AgentSummary {
  id: string;
  name: string;
  domain: string;
  mode: string;
  status: string;
  mission: string;
  creditBalance: number;
  operatingPublicKey: string;
  cyclesPerDay: number;
  profileImageUrl?: string | null;
  registryTxHash?: string | null;
}

interface CreatorBootstrap {
  id: string;
  telegramUsername: string | null;
  telegramLinked: boolean;
  nextOfKinPublicKey: string | null;
  agents: AgentSummary[];
}

interface AgentContextValue {
  creatorId: string;
  telegramLinked: boolean;
  agents: AgentSummary[];
  selectedAgentId: string | null;
  selectedAgent: AgentSummary | null;
  setSelectedAgentId: (id: string) => void;
  refreshAgents: () => Promise<void>;
  openDeployWizard: () => void;
  pendingTour: DashboardTourPayload | null;
  clearPendingTour: () => void;
  manualTourRequested: boolean;
  requestDashboardTour: () => void;
  clearManualTourRequest: () => void;
}

const AGENT_CONTEXT_KEY = Symbol.for("immortal.agentContext");

/** Singleton context — avoids duplicate module instances under Turbopack monorepo root. */
function getAgentContext(): Context<AgentContextValue | null> {
  const globalStore = globalThis as typeof globalThis & {
    [key: symbol]: Context<AgentContextValue | null> | undefined;
  };
  if (!globalStore[AGENT_CONTEXT_KEY]) {
    globalStore[AGENT_CONTEXT_KEY] = createContext<AgentContextValue | null>(
      null,
    );
  }
  return globalStore[AGENT_CONTEXT_KEY];
}

const AgentContext = getAgentContext();

export function AgentProvider({
  creator,
  children,
}: {
  creator: CreatorBootstrap;
  children: React.ReactNode;
}) {
  const [agents, setAgents] = useState<AgentSummary[]>(creator.agents);
  const [telegramUsername, setTelegramUsername] = useState(
    creator.telegramUsername,
  );
  const [telegramLinked, setTelegramLinked] = useState(creator.telegramLinked);
  const [nextOfKinPublicKey, setNextOfKinPublicKey] = useState(
    creator.nextOfKinPublicKey,
  );
  const [selectedAgentId, setSelectedAgentIdState] = useState<string | null>(
    creator.agents[0]?.id ?? null,
  );
  const [deployOpen, setDeployOpen] = useState(
    () => creator.agents.length === 0,
  );
  const [pendingTour, setPendingTour] = useState<DashboardTourPayload | null>(
    null,
  );
  const [manualTourRequested, setManualTourRequested] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && creator.agents.some((agent) => agent.id === stored)) {
      setSelectedAgentIdState(stored);
    }
  }, [creator.agents]);

  const setSelectedAgentId = useCallback((id: string) => {
    setSelectedAgentIdState(id);
    localStorage.setItem(STORAGE_KEY, id);
  }, []);

  const refreshAgents = useCallback(async () => {
    const res = await fetch("/api/auth/session");
    if (!res.ok) return;
    const data = await res.json();
    if (!data.authenticated) return;

    const nextAgents = (data.creator.agents ?? []) as AgentSummary[];
    setAgents(nextAgents);
    setTelegramUsername(data.creator.telegramUsername ?? null);
    setTelegramLinked(
      Boolean(data.creator.telegramLinked ?? data.creator.telegramChatId),
    );
    setNextOfKinPublicKey(data.creator.nextOfKinPublicKey ?? null);

    setSelectedAgentIdState((current) => {
      if (current && nextAgents.some((agent) => agent.id === current)) {
        return current;
      }
      const fallback = nextAgents[0]?.id ?? null;
      if (fallback) localStorage.setItem(STORAGE_KEY, fallback);
      return fallback;
    });
  }, []);

  const selectedAgent = useMemo(
    () => agents.find((agent) => agent.id === selectedAgentId) ?? null,
    [agents, selectedAgentId],
  );

  const requestDashboardTour = useCallback(() => {
    setManualTourRequested(true);
  }, []);

  const clearManualTourRequest = useCallback(() => {
    setManualTourRequested(false);
  }, []);

  const value = useMemo<AgentContextValue>(
    () => ({
      creatorId: creator.id,
      telegramLinked,
      agents,
      selectedAgentId,
      selectedAgent,
      setSelectedAgentId,
      refreshAgents,
      openDeployWizard: () => setDeployOpen(true),
      pendingTour,
      clearPendingTour: () => setPendingTour(null),
      manualTourRequested,
      requestDashboardTour,
      clearManualTourRequest,
    }),
    [
      creator.id,
      telegramLinked,
      agents,
      selectedAgentId,
      selectedAgent,
      setSelectedAgentId,
      refreshAgents,
      pendingTour,
      manualTourRequested,
      requestDashboardTour,
      clearManualTourRequest,
    ],
  );

  return (
    <AgentContext.Provider value={value}>
      {children}
      {deployOpen && (
        <DeployWizard
          creatorId={creator.id}
          initialTelegramUsername={telegramUsername}
          initialNextOfKin={nextOfKinPublicKey}
          onClose={() => setDeployOpen(false)}
          onDeployed={async (result) => {
            const wasFirstAgent = agents.length === 0;
            setDeployOpen(false);
            const res = await fetch("/api/auth/session");
            if (res.ok) {
              const data = await res.json();
              if (data.authenticated) {
                const nextAgents = (data.creator.agents ?? []) as AgentSummary[];
                setAgents(nextAgents);
                setTelegramUsername(data.creator.telegramUsername ?? null);
                setTelegramLinked(
                  Boolean(
                    data.creator.telegramLinked ?? data.creator.telegramChatId,
                  ),
                );
                setNextOfKinPublicKey(data.creator.nextOfKinPublicKey ?? null);
                if (nextAgents[0]) {
                  setSelectedAgentId(nextAgents[0].id);
                }
                if (wasFirstAgent) {
                  setPendingTour(result);
                }
                return;
              }
            }
            await refreshAgents();
            if (wasFirstAgent) {
              setPendingTour(result);
            }
          }}
        />
      )}
    </AgentContext.Provider>
  );
}

export function useAgentContext(): AgentContextValue {
  const ctx = useContext(AgentContext);
  if (!ctx) {
    throw new Error("useAgentContext must be used within AgentProvider");
  }
  return ctx;
}

export function useOptionalAgentContext(): AgentContextValue | null {
  return useContext(AgentContext);
}
