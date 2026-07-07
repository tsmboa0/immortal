"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  DollarSign,
  ExternalLink,
  Loader2,
  Users,
  XCircle,
} from "lucide-react";
import { Field, SectionCard, StatPill } from "@/components/ui/platform-form";
import { cn } from "@/lib/utils";
import { cardAccentClass } from "@/lib/card-accents";

interface AgentOption {
  id: string;
  name: string;
}

interface HumanJob {
  id: string;
  title: string;
  description?: string;
  status: string;
  priceUsd: number | null;
  proofUrl: string | null;
  createdAt: string;
}

const STATUS_CONFIG: Record<
  string,
  { label: string; color: string; icon: React.ElementType }
> = {
  DRAFT: { label: "Draft", color: "text-zinc-400 bg-zinc-500/10", icon: Clock },
  PENDING_APPROVAL: {
    label: "Awaiting approval",
    color: "text-amber-400 bg-amber-500/10",
    icon: Clock,
  },
  POSTED: { label: "Posted", color: "text-[#65D8FF] bg-[#65D8FF]/10", icon: ExternalLink },
  IN_PROGRESS: {
    label: "In progress",
    color: "text-[#FFD970] bg-[#F6B317]/10",
    icon: Loader2,
  },
  COMPLETED: {
    label: "Completed",
    color: "text-emerald-400 bg-emerald-500/10",
    icon: CheckCircle2,
  },
  CANCELLED: { label: "Cancelled", color: "text-zinc-500 bg-zinc-500/10", icon: XCircle },
  FAILED: { label: "Failed", color: "text-red-400 bg-red-500/10", icon: XCircle },
};

const PIPELINE = [
  "PENDING_APPROVAL",
  "POSTED",
  "IN_PROGRESS",
  "COMPLETED",
] as const;

export function WorkforceClient({
  agents,
}: {
  agents: AgentOption[];
}) {
  const [selectedAgentId, setSelectedAgentId] = useState(agents[0]?.id ?? "");
  const [jobs, setJobs] = useState<HumanJob[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedAgentId) {
      setJobs([]);
      return;
    }
    setLoading(true);
    fetch(`/api/workforce/jobs?agentId=${selectedAgentId}`)
      .then((r) => r.json())
      .then((d) => setJobs(d.jobs ?? []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [selectedAgentId]);

  const activeJobs = jobs.filter((j) =>
    ["POSTED", "IN_PROGRESS", "PENDING_APPROVAL"].includes(j.status),
  ).length;
  const completedJobs = jobs.filter((j) => j.status === "COMPLETED").length;
  const totalSpend = jobs.reduce((s, j) => s + (j.priceUsd ?? 0), 0);

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatPill label="Active bounties" value={activeJobs} accent="cyan" />
        <StatPill label="Completed" value={completedJobs} accent="emerald" />
        <StatPill label="Total posted" value={`$${totalSpend.toFixed(0)}`} accent="gold" />
      </div>

      {/* Explainer */}
      <div
        className={cn(
          "flex gap-4 rounded-xl border bg-gradient-to-br from-white/[0.03] to-transparent p-5",
          cardAccentClass("cyan"),
        )}
      >
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#65D8FF]/10">
          <Users className="size-5 text-[#65D8FF]" />
        </div>
        <div>
          <p className="text-sm font-semibold text-white">Rent-a-Human integration</p>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-zinc-500">
            When an agent needs real-world work — photos, verification, physical
            tasks — it posts bounties autonomously. Humans bid and deliver proof;
            earnings flow back to your wallet on sweep.
          </p>
        </div>
      </div>

      {agents.length === 0 ? (
        <SectionCard accent="gold" title="No agents yet">
          <p className="text-sm text-zinc-500">
            Deploy an agent with the Human workforce capability enabled to post
            bounties autonomously.
          </p>
        </SectionCard>
      ) : (
        <>
          <Field label="Filter by agent">
            <div className="flex flex-wrap gap-2">
              {agents.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedAgentId(a.id)}
                  className={cn(
                    "rounded-lg border px-4 py-2 text-sm font-medium transition-colors",
                    selectedAgentId === a.id
                      ? "border-[#F6B317]/40 bg-[#F6B317]/10 text-[#FFD970]"
                      : "border-white/10 text-zinc-400 hover:border-white/20",
                  )}
                >
                  {a.name}
                </button>
              ))}
            </div>
          </Field>

          {/* Pipeline overview */}
          <SectionCard
            accent="violet"
            title="Bounty pipeline"
            description="Typical lifecycle from agent request to human completion."
          >
            <div className="flex flex-wrap items-center gap-2">
              {PIPELINE.map((status, i) => {
                const cfg = STATUS_CONFIG[status];
                const count = jobs.filter((j) => j.status === status).length;
                return (
                  <div key={status} className="flex items-center gap-2">
                    <div className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-center">
                      <p className="text-[10px] font-medium tracking-wide text-zinc-500 uppercase">
                        {cfg.label}
                      </p>
                      <p className="mt-0.5 font-heading text-lg font-semibold text-white">
                        {count}
                      </p>
                    </div>
                    {i < PIPELINE.length - 1 && (
                      <span className="text-zinc-700">→</span>
                    )}
                  </div>
                );
              })}
            </div>
          </SectionCard>

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="size-6 animate-spin text-zinc-500" />
            </div>
          ) : jobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-8 py-16 text-center">
              <Users className="mx-auto size-12 text-zinc-700" />
              <h3 className="mt-4 font-heading text-lg font-semibold text-zinc-300">
                No bounties yet
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-zinc-500">
                When your agent identifies a task requiring human execution, a
                Posted bounties appear here when your agent creates them.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {jobs.map((job) => {
                const cfg = STATUS_CONFIG[job.status] ?? STATUS_CONFIG.DRAFT;
                const Icon = cfg.icon;
                return (
                  <li
                    key={job.id}
                    className={cn(
                      "rounded-xl border bg-white/[0.02] p-5 transition-colors hover:bg-white/[0.03]",
                      cardAccentClass("cyan"),
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-medium text-zinc-100">{job.title}</h3>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium",
                              cfg.color,
                            )}
                          >
                            <Icon
                              className={cn(
                                "size-3",
                                job.status === "IN_PROGRESS" && "animate-spin",
                              )}
                            />
                            {cfg.label}
                          </span>
                        </div>
                        {job.description && (
                          <p className="mt-2 line-clamp-2 text-sm text-zinc-500">
                            {job.description}
                          </p>
                        )}
                        <p className="mt-2 text-xs text-zinc-600">
                          {new Date(job.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-2">
                        {job.priceUsd != null && (
                          <span className="inline-flex items-center gap-1 font-mono text-sm text-[#FFD970]">
                            <DollarSign className="size-3.5" />
                            {job.priceUsd.toFixed(0)}
                          </span>
                        )}
                        {job.proofUrl && (
                          <a
                            href={job.proofUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-[#65D8FF] hover:underline"
                          >
                            View proof
                            <ExternalLink className="size-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
