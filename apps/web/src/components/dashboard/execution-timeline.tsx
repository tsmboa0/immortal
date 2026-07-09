"use client";

import { ModelSelectorPill } from "@/components/dashboard/model-selector-pill";
import { OpsCard } from "@/components/dashboard/ops-ui";
import type { AgentOpsSnapshot } from "@/components/dashboard/ops-types";
import { cn } from "@/lib/utils";

function formatEventType(type: string) {
  return type.replace(/_/g, " ");
}

export function ExecutionTimeline({ ops }: { ops: AgentOpsSnapshot }) {
  const { timeline } = ops;
  const isSleeping = ops.ops.state === "sleeping";

  return (
    <OpsCard emphasis="primary" accent="gold" data-tour="execution-timeline">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-heading text-base font-semibold text-white">
            Execution timeline
          </h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Live record of what your agent has done
            {timeline.length > 0 && (
              <span className="text-zinc-600"> · {timeline.length} recent</span>
            )}
          </p>
        </div>
        {timeline.length > 0 && (
          <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.06] bg-white/[0.03] px-2 py-1 text-[10px] text-zinc-500">
            <span
              className={cn(
                "size-1.5 rounded-full",
                isSleeping ? "bg-zinc-600" : "bg-emerald-400 animate-pulse-glow",
              )}
            />
            {isSleeping ? "Sleeping" : "Monitoring"}
          </div>
        )}
      </div>

      {timeline.length === 0 ? (
        <div className="py-8 text-center">
          <p className="text-sm text-zinc-500">No executions yet</p>
          <p className="mt-1 text-xs text-zinc-600">
            Awaken your agent and fund its wallet to start the timeline.
          </p>
        </div>
      ) : (
        <ol className="relative mt-4 space-y-0 border-l border-[#F6B317]/20 pl-3.5">
          {timeline.map((step, i) => (
            <li
              key={step.id}
              className={cn(
                "animate-fade-up relative pb-3 last:pb-0",
                i === timeline.length - 1 && "pb-0",
              )}
              style={{ animationDelay: `${i * 40}ms` }}
            >
              <span className="absolute -left-[17px] top-1.5 size-2 rounded-full bg-[#F6B317]/70 ring-2 ring-[#0c0c0e]" />
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <time className="font-mono text-[10px] font-medium text-[#FFD970]">
                  {step.time}
                </time>
                <span className="text-[10px] font-semibold tracking-wide text-zinc-600 uppercase">
                  {formatEventType(step.type)}
                </span>
              </div>
              <p className="mt-0.5 text-xs font-medium leading-snug text-zinc-200">
                {step.label}
              </p>
            </li>
          ))}
        </ol>
      )}
    </OpsCard>
  );
}

export function AgentReasoningPanel({ ops }: { ops: AgentOpsSnapshot }) {
  const { reasoning } = ops;

  return (
    <OpsCard emphasis="primary" className="flex h-full flex-col" accent="cyan" data-tour="reasoning">
      <h3 className="font-heading text-base font-semibold text-white">
        Reasoning
      </h3>
      <p className="mt-0.5 text-xs text-zinc-500">
        How your agent is evaluating its next move
      </p>

      <ul className="mt-4 space-y-2">
        {reasoning.bullets.map((bullet) => (
          <li
            key={bullet}
            className="flex items-start gap-2 text-xs leading-relaxed text-zinc-300"
          >
            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#65D8FF]" />
            {bullet}
          </li>
        ))}
      </ul>

      <div className="mt-4 rounded-lg border border-[#F6B317]/20 bg-[#F6B317]/[0.06] p-3">
        <p className="text-[10px] font-semibold tracking-wide text-[#F6B317]/80 uppercase">
          Decision
        </p>
        <p className="mt-1 text-xs font-medium text-[#FFD970]">
          {reasoning.decision}
        </p>
      </div>

      <ModelSelectorPill />
    </OpsCard>
  );
}
