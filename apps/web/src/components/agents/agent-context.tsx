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
}

interface CreatorBootstrap {
  id: string;
  telegramUsername: string | null;
  nextOfKinPublicKey: string | null;
  agents: AgentSummary[];
}

interface AgentContextValue {
  agents: AgentSummary[];
  selectedAgentId: string | null;
  selectedAgent: AgentSummary | null;
  setSelectedAgentId: (id: string) => void;
  refreshAgents: () => Promise<void>;
  openDeployWizard: () => void;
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
  const [nextOfKinPublicKey, setNextOfKinPublicKey] = useState(
    creator.nextOfKinPublicKey,
  );
  const [selectedAgentId, setSelectedAgentIdState] = useState<string | null>(
    creator.agents[0]?.id ?? null,
  );
  const [deployOpen, setDeployOpen] = useState(false);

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

  const value = useMemo<AgentContextValue>(
    () => ({
      agents,
      selectedAgentId,
      selectedAgent,
      setSelectedAgentId,
      refreshAgents,
      openDeployWizard: () => setDeployOpen(true),
    }),
    [agents, selectedAgentId, selectedAgent, setSelectedAgentId, refreshAgents],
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
          onDeployed={async () => {
            setDeployOpen(false);
            const res = await fetch("/api/auth/session");
            if (res.ok) {
              const data = await res.json();
              if (data.authenticated) {
                const nextAgents = (data.creator.agents ?? []) as AgentSummary[];
                setAgents(nextAgents);
                setTelegramUsername(data.creator.telegramUsername ?? null);
                setNextOfKinPublicKey(data.creator.nextOfKinPublicKey ?? null);
                if (nextAgents[0]) {
                  setSelectedAgentId(nextAgents[0].id);
                }
                return;
              }
            }
            await refreshAgents();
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
