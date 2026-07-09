import { cn } from "@/lib/utils";
import { CARD_ACCENT_BORDERS, type CardAccent } from "@/lib/card-accents";

export type { CardAccent as OpsCardAccent };

export function SectionDivider({
  title,
  className,
}: {
  title: string;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-4 py-1", className)}>
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#F6B317]/25 to-transparent" />
      <span className="shrink-0 text-[11px] font-semibold tracking-[0.18em] text-zinc-500 uppercase">
        {title}
      </span>
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#F6B317]/25 to-transparent" />
    </div>
  );
}

export function LiveDot({ active = true, className }: { active?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex size-2.5 rounded-full",
        active ? "bg-emerald-400 animate-pulse-glow" : "bg-zinc-600",
        className,
      )}
    />
  );
}

export function ProgressBar({
  value,
  className,
  barClassName,
}: {
  value: number;
  className?: string;
  barClassName?: string;
}) {
  const pct = Math.min(100, Math.max(0, value));
  return (
    <div
      className={cn(
        "h-2 overflow-hidden rounded-full bg-white/[0.06]",
        className,
      )}
    >
      <div
        className={cn(
          "h-full rounded-full bg-gradient-to-r from-[#FFD970] to-[#F6B317] transition-all duration-700",
          barClassName,
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

const ACCENT_BORDERS = CARD_ACCENT_BORDERS;

export function OpsCard({
  children,
  className,
  emphasis = "default",
  accent,
  ...props
}: {
  children: React.ReactNode;
  className?: string;
  emphasis?: "hero" | "primary" | "default" | "subtle";
  accent?: CardAccent;
} & React.ComponentPropsWithoutRef<"div">) {
  const accentBorder = accent ? ACCENT_BORDERS[accent] : null;

  const styles = {
    hero: cn(
      "rounded-2xl border bg-gradient-to-br from-[#F6B317]/[0.08] via-[#0c0c0e] to-[#0a0a0c] p-4 shadow-[0_0_40px_rgba(246,179,23,0.06)] md:p-5",
      accentBorder ?? "border-[#F6B317]/30",
    ),
    primary: cn(
      "rounded-xl border bg-[#0c0c0e] p-4",
      accentBorder ?? "border-white/[0.1]",
    ),
    default: cn(
      "rounded-2xl border bg-[#0a0a0c]/80 p-5",
      accentBorder ?? "border-white/[0.06]",
    ),
    subtle: cn(
      "rounded-xl border bg-white/[0.02] p-4",
      accentBorder ?? "border-white/[0.04]",
    ),
  };

  return (
    <div className={cn(styles[emphasis], className)} {...props}>
      {children}
    </div>
  );
}
