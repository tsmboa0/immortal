"use client";

import { useCallback, useEffect, useState } from "react";
import type { AgentOpsSnapshot } from "@/components/dashboard/ops-types";

export function useAgentOps(agentId: string | null, intervalMs = 12_000) {
  const [data, setData] = useState<AgentOpsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!agentId) return;
    try {
      const res = await fetch(`/api/agents/${agentId}/ops`);
      if (!res.ok) return;
      const json = await res.json();
      setData(json);
    } catch {
      /* keep last snapshot */
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => {
    if (!agentId) {
      setData(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    refresh();
    const timer = setInterval(refresh, intervalMs);
    return () => clearInterval(timer);
  }, [agentId, intervalMs, refresh]);

  return { data, loading, refresh };
}

export function useCountdown(seconds: number | null | undefined) {
  const [remaining, setRemaining] = useState(seconds ?? 0);

  useEffect(() => {
    setRemaining(seconds ?? 0);
    if (!seconds || seconds <= 0) return;

    const timer = setInterval(() => {
      setRemaining((r) => Math.max(0, r - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [seconds]);

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const label =
    remaining <= 0
      ? "Now"
      : remaining >= 3600
        ? `${Math.floor(remaining / 3600)}h ${Math.floor((remaining % 3600) / 60)}m`
        : `${mins}:${secs.toString().padStart(2, "0")}`;
  return {
    remaining,
    label,
  };
}
