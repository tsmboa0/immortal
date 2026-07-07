"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Plus } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { useAgentContext } from "@/components/agents/agent-context";
import { cn } from "@/lib/utils";

function statusDotClass(status: string): string {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-400";
    case "PAUSED":
    case "DRAFT":
      return "bg-zinc-500";
    case "INSUFFICIENT_FUNDS":
    case "INSUFFICIENT_CREDITS":
      return "bg-amber-400";
    default:
      return "bg-zinc-600";
  }
}

export function AgentSwitcherMenu() {
  const {
    agents,
    selectedAgent,
    selectedAgentId,
    setSelectedAgentId,
    openDeployWizard,
  } = useAgentContext();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  if (!selectedAgent && agents.length === 0) {
    return (
      <button
        type="button"
        onClick={openDeployWizard}
        className="flex size-10 items-center justify-center rounded-full border border-dashed border-[#F6B317]/40 bg-[#F6B317]/10 text-[#FFD970] transition-colors hover:border-[#F6B317]/60 hover:bg-[#F6B317]/15"
        aria-label="Deploy your first agent"
        title="Deploy agent"
      >
        <Plus className="size-4" />
      </button>
    );
  }

  if (!selectedAgent) return null;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "flex size-10 items-center justify-center rounded-full border transition-all",
          "hover:ring-2 hover:ring-[#F6B317]/25",
          open
            ? "border-[#F6B317]/50 ring-2 ring-[#F6B317]/20"
            : "border-white/10 bg-white/[0.04]",
        )}
        aria-label="Switch agent"
        aria-expanded={open}
        title={selectedAgent.name}
      >
        <AgentAvatar
          name={selectedAgent.name}
          profileImageUrl={selectedAgent.profileImageUrl}
          size="md"
          className="ring-0"
        />
        {agents.length > 1 && (
          <ChevronDown
            className={cn(
              "pointer-events-none absolute -bottom-0.5 -right-0.5 size-3 rounded-full bg-[#0c0c0e] text-zinc-400 ring-1 ring-white/10",
              open && "rotate-180 text-[#FFD970]",
            )}
          />
        )}
      </button>

      {open && (
        <div className="absolute top-[calc(100%+8px)] right-0 z-50 w-72 overflow-hidden rounded-xl border border-white/10 bg-[#0c0c0e] shadow-2xl shadow-black/60">
          <div className="border-b border-white/[0.06] px-4 py-3">
            <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase">
              Your agents
            </p>
            <p className="mt-1 text-sm font-medium text-white">
              {selectedAgent.name}
            </p>
          </div>

          <ul className="max-h-64 overflow-y-auto p-1.5">
            {agents.map((agent) => {
              const active = agent.id === selectedAgentId;
              return (
                <li key={agent.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAgentId(agent.id);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors",
                      active
                        ? "bg-[#F6B317]/12 ring-1 ring-[#F6B317]/25"
                        : "hover:bg-white/[0.06]",
                    )}
                  >
                    <AgentAvatar
                      name={agent.name}
                      profileImageUrl={agent.profileImageUrl}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-zinc-100">
                        {agent.name}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-500">
                        <span
                          className={cn(
                            "size-1.5 rounded-full",
                            statusDotClass(agent.status),
                          )}
                        />
                        {agent.domain} · {agent.mode.toLowerCase()}
                      </p>
                    </div>
                    {active && (
                      <Check className="size-4 shrink-0 text-[#FFD970]" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="border-t border-white/[0.06] p-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                openDeployWizard();
              }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-[#FFD970] transition-colors hover:bg-[#F6B317]/10"
            >
              <span className="flex size-8 items-center justify-center rounded-full bg-[#F6B317]/15">
                <Plus className="size-4" />
              </span>
              Deploy new agent
            </button>
            <Link
              href="/dashboard"
              onClick={() => setOpen(false)}
              className="mt-0.5 flex w-full items-center justify-center rounded-lg px-3 py-2 text-[11px] text-zinc-500 transition-colors hover:text-zinc-300"
            >
              Open dashboard
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
