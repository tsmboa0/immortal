import type { AgentMode } from "@immortal/db";

/** Runs per active burst before a long rest period. */
export const BURST_RUN_COUNT = 5;

/** Pause between runs inside a burst (agent stays "active" in UI). */
export const BURST_PAUSE_MS = 2 * 60 * 1000;

/** Gaps shorter than this are burst pauses, not long sleep. */
export const LONG_SLEEP_THRESHOLD_MS = 5 * 60 * 1000;

const AVG_CYCLE_MS = 2 * 60 * 1000;

/** Fixed long rest between bursts — primary scheduling knob per mode. */
export const LONG_SLEEP_MS_BY_MODE: Record<AgentMode, number> = {
  AGGRESSIVE: 90 * 60 * 1000,
  MODERATE: 4 * 60 * 60 * 1000,
  CONSERVATIVE: 6 * 60 * 60 * 1000,
};

export const LONG_SLEEP_LABEL_BY_MODE: Record<AgentMode, string> = {
  AGGRESSIVE: "1.5h",
  MODERATE: "4h",
  CONSERVATIVE: "6h",
};

function estimateBurstActiveMs(): number {
  return (
    (BURST_RUN_COUNT - 1) * BURST_PAUSE_MS + BURST_RUN_COUNT * AVG_CYCLE_MS
  );
}

export function longSleepMsForMode(mode: string): number {
  return (
    LONG_SLEEP_MS_BY_MODE[mode as AgentMode] ??
    LONG_SLEEP_MS_BY_MODE.MODERATE
  );
}

/** Approximate cycles/day implied by burst size + fixed long sleep (for fuel estimates). */
export function estimateCyclesPerDay(mode: string): number {
  const longSleep = longSleepMsForMode(mode);
  const periodMs = longSleep + estimateBurstActiveMs();
  const burstsPerDay = 86_400_000 / periodMs;
  return Math.max(1, Math.round(burstsPerDay * BURST_RUN_COUNT));
}

export function scheduleAfterCycle(params: {
  mode: string;
  burstRunsCompleted: number;
  now?: number;
}): {
  burstRunsCompleted: number;
  nextCycleAt: Date;
  longSleep: boolean;
} {
  const now = params.now ?? Date.now();
  const nextBurst = params.burstRunsCompleted + 1;

  if (nextBurst >= BURST_RUN_COUNT) {
    return {
      burstRunsCompleted: 0,
      nextCycleAt: new Date(now + longSleepMsForMode(params.mode)),
      longSleep: true,
    };
  }

  return {
    burstRunsCompleted: nextBurst,
    nextCycleAt: new Date(now + BURST_PAUSE_MS),
    longSleep: false,
  };
}

export function isInLongSleep(params: {
  burstRunsCompleted: number;
  lastCycleAt: Date | null;
  nextCycleAt: Date | null;
  now?: number;
}): boolean {
  const now = params.now ?? Date.now();
  if (!params.nextCycleAt) return false;

  const untilNext = params.nextCycleAt.getTime() - now;
  if (untilNext <= 0) return false;

  if (untilNext > LONG_SLEEP_THRESHOLD_MS) return true;

  if (params.burstRunsCompleted > 0) return false;

  if (!params.lastCycleAt) return false;

  const gap = params.nextCycleAt.getTime() - params.lastCycleAt.getTime();
  return gap > LONG_SLEEP_THRESHOLD_MS;
}
