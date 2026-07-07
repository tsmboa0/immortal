import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<
  string,
  { label: string; className: string; dot: string; pulse?: boolean }
> = {
  ACTIVE: {
    label: "Alive",
    className: "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30",
    dot: "bg-emerald-400",
    pulse: true,
  },
  PAUSED: {
    label: "Dormant",
    className: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
    dot: "bg-amber-400",
  },
  DRAFT: {
    label: "Draft",
    className: "bg-zinc-500/15 text-zinc-400 ring-zinc-500/25",
    dot: "bg-zinc-500",
  },
  DEPLOYING: {
    label: "Awakening",
    className: "bg-[#65D8FF]/15 text-[#65D8FF] ring-[#65D8FF]/30",
    dot: "bg-[#65D8FF]",
    pulse: true,
  },
  INSUFFICIENT_FUNDS: {
    label: "Needs fuel",
    className: "bg-red-500/15 text-red-400 ring-red-500/30",
    dot: "bg-red-400",
  },
  INSUFFICIENT_CREDITS: {
    label: "Low AI fuel",
    className: "bg-orange-500/15 text-orange-400 ring-orange-500/30",
    dot: "bg-orange-400",
  },
};

export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const cfg = STATUS_STYLES[status] ?? STATUS_STYLES.DRAFT;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset",
        cfg.className,
        className,
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          cfg.dot,
          cfg.pulse && "animate-pulse-glow",
        )}
      />
      {cfg.label}
    </span>
  );
}

export function truncateKey(key: string, start = 8, end = 6) {
  if (key.length <= start + end + 1) return key;
  return `${key.slice(0, start)}…${key.slice(-end)}`;
}
