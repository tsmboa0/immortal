"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ExternalLink, Loader2 } from "lucide-react";
import { OpsCard } from "@/components/dashboard/ops-ui";
import type { AgentOpsSnapshot } from "@/components/dashboard/ops-types";
import { getCasperExplorerTxUrl } from "@/lib/casper-explorer";
import { cn } from "@/lib/utils";

interface ActivityEvent {
  id: string;
  type: string;
  summary: string;
  txHash?: string | null;
  createdAt: string;
}

function MiniChart({
  data,
  labels,
  title,
  color = "gold",
}: {
  data: number[];
  labels: string[];
  title: string;
  color?: "gold" | "cyan" | "emerald";
}) {
  const max = Math.max(...data, 1);
  const barColors = {
    gold: "from-[#F6B317] to-[#FFD970]/50",
    cyan: "from-[#65D8FF] to-[#65D8FF]/40",
    emerald: "from-emerald-500 to-emerald-400/50",
  };

  return (
    <OpsCard emphasis="subtle" accent={color} className="flex flex-col">
      <p className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
        {title}
      </p>
      <div className="mt-4 flex h-24 items-end gap-1.5">
        {data.map((v, i) => (
          <div key={labels[i]} className="group flex flex-1 flex-col items-center gap-1">
            <div
              className={cn(
                "w-full rounded-t bg-gradient-to-t transition-all",
                barColors[color],
                v === 0 && "from-white/5 to-white/10",
              )}
              style={{
                height: `${Math.max((v / max) * 100, v > 0 ? 12 : 6)}%`,
                minHeight: v > 0 ? 6 : 3,
              }}
            />
            <span className="text-[9px] text-zinc-600">{labels[i]}</span>
          </div>
        ))}
      </div>
    </OpsCard>
  );
}

export function AnalyticsRow({ ops }: { ops: AgentOpsSnapshot }) {
  const { analytics, ops: live } = ops;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MiniChart
        title="Treasury (CSPR value)"
        data={analytics.treasuryGrowth}
        labels={analytics.labels}
        color="gold"
      />
      <MiniChart
        title="Daily profit"
        data={analytics.dailyProfit}
        labels={analytics.labels}
        color="emerald"
      />
      <MiniChart
        title="On-chain actions"
        data={analytics.cycleCompletion}
        labels={analytics.labels}
        color="cyan"
      />
      <OpsCard emphasis="subtle" accent="gold">
        <p className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
          Agent confidence
        </p>
        <p className="mt-3 font-heading text-3xl font-bold text-[#FFD970]">
          {live.confidence}%
        </p>
        <p className="mt-2 text-xs text-zinc-500">
          Success rate {live.successRate}% across recent executions
        </p>
      </OpsCard>
    </div>
  );
}

export function RecentActivity({ agentId }: { agentId: string }) {
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);

  const loadPage = useCallback(
    async (nextPage: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const res = await fetch(
          `/api/agents/${agentId}/events?page=${nextPage}&limit=15`,
        );
        if (!res.ok) return;
        const data = await res.json();
        setEvents((prev) =>
          append ? [...prev, ...(data.events ?? [])] : (data.events ?? []),
        );
        setPage(data.page ?? nextPage);
        setTotal(data.total ?? 0);
        setHasMore(Boolean(data.hasMore));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [agentId],
  );

  useEffect(() => {
    setEvents([]);
    setPage(1);
    loadPage(1, false);
  }, [agentId, loadPage]);

  const loadMore = () => {
    if (loadingMore || !hasMore) return;
    loadPage(page + 1, true);
  };

  return (
    <OpsCard emphasis="default" accent="cyan" className="flex flex-col" data-tour="recent-activity">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-heading text-base font-semibold text-white">
            Recent activity
          </h3>
          <p className="mt-1 text-xs text-zinc-500">
            Latest autonomous actions and treasury events
            {total > 0 && (
              <span className="text-zinc-600"> · {total} total</span>
            )}
          </p>
        </div>
      </div>

      {loading && events.length === 0 ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-5 animate-spin text-zinc-500" />
        </div>
      ) : events.length === 0 ? (
        <p className="py-8 text-center text-sm text-zinc-500">
          No activity recorded yet.
        </p>
      ) : (
        <>
          <ul
            ref={listRef}
            className="mt-4 max-h-[min(420px,50vh)] divide-y divide-white/[0.04] overflow-y-auto overscroll-contain pr-1"
          >
            {events.map((event) => (
              <li
                key={event.id}
                className="flex items-start justify-between gap-4 py-3 first:pt-0"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold tracking-wide text-[#65D8FF] uppercase">
                    {event.type.replace(/_/g, " ")}
                  </p>
                  <p className="mt-0.5 text-sm text-zinc-400">{event.summary}</p>
                  {event.txHash && (
                    <a
                      href={getCasperExplorerTxUrl(event.txHash)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-[#65D8FF]/20 bg-[#65D8FF]/5 px-2 py-0.5 font-mono text-[10px] text-[#65D8FF] transition-colors hover:border-[#65D8FF]/40 hover:bg-[#65D8FF]/10"
                    >
                      {event.txHash.slice(0, 10)}…{event.txHash.slice(-6)}
                      <ExternalLink className="size-2.5 shrink-0 opacity-70" />
                    </a>
                  )}
                  <time className="mt-1 block text-[10px] text-zinc-600 md:hidden">
                    {new Date(event.createdAt).toLocaleString(undefined, {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </div>
                <time className="hidden shrink-0 text-[11px] text-zinc-600 md:block">
                  {new Date(event.createdAt).toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
              </li>
            ))}
          </ul>

          {hasMore && (
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] py-2 text-xs font-medium text-zinc-400 transition-colors hover:border-[#65D8FF]/30 hover:text-[#65D8FF] disabled:opacity-50"
            >
              {loadingMore ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Loading…
                </>
              ) : (
                <>
                  Load more
                  <ChevronDown className="size-3.5" />
                </>
              )}
            </button>
          )}
        </>
      )}
    </OpsCard>
  );
}
