"use client";

import Link from "next/link";
import { ArrowRight, Store, Users } from "lucide-react";
import { OpsCard } from "@/components/dashboard/ops-ui";
import type { AgentOpsSnapshot } from "@/components/dashboard/ops-types";

export function MarketplaceWidget({ ops }: { ops: AgentOpsSnapshot }) {
  const skills = ops.marketplace.recommended;

  return (
    <OpsCard emphasis="default" accent="gold">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Store className="size-4 text-[#FFD970]" />
          <h3 className="font-heading text-base font-semibold text-white">
            Recommended skills
          </h3>
        </div>
        <Link
          href="/marketplace"
          className="flex items-center gap-1 text-xs text-zinc-500 hover:text-[#FFD970]"
        >
          Browse
          <ArrowRight className="size-3" />
        </Link>
      </div>

      {skills.length === 0 ? (
        <p className="mt-4 text-sm text-zinc-500">
          No marketplace listings yet.
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {skills.map((skill) => (
            <li key={skill.id}>
              <Link
                href="/marketplace"
                className="flex items-center justify-between rounded-lg border border-white/[0.04] bg-white/[0.02] px-3 py-2.5 transition-colors hover:border-[#F6B317]/20 hover:bg-[#F6B317]/[0.04]"
              >
                <span className="text-sm text-zinc-300">{skill.name}</span>
                <span className="text-[10px] tracking-wide text-zinc-600 uppercase">
                  {skill.category}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </OpsCard>
  );
}

export function WorkforceWidget({ ops }: { ops: AgentOpsSnapshot }) {
  const { workforce } = ops;

  return (
    <OpsCard emphasis="default" accent="cyan">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="size-4 text-[#65D8FF]" />
          <h3 className="font-heading text-base font-semibold text-white">
            Human workforce
          </h3>
        </div>
        <Link
          href="/workforce"
          className="flex items-center gap-1 text-xs text-zinc-500 hover:text-[#65D8FF]"
        >
          Open
          <ArrowRight className="size-3" />
        </Link>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-3">
        <Stat label="Active" value={String(workforce.active)} />
        <Stat label="Done" value={String(workforce.completed)} />
        <Stat label="Avg cost" value={`${workforce.avgCostCSPR}`} suffix="CSPR" />
      </div>
    </OpsCard>
  );
}

function Stat({
  label,
  value,
  suffix,
}: {
  label: string;
  value: string;
  suffix?: string;
}) {
  return (
    <div className="rounded-lg bg-white/[0.03] px-3 py-2.5 text-center">
      <p className="text-[10px] text-zinc-500 uppercase">{label}</p>
      <p className="mt-1 font-heading text-lg font-bold text-white">
        {value}
        {suffix && (
          <span className="ml-0.5 text-[10px] font-normal text-zinc-500">
            {suffix}
          </span>
        )}
      </p>
    </div>
  );
}
