import { formatCsprDisplay, formatCsprFull } from "@/lib/casper-balance";
import { cn } from "@/lib/utils";

interface CsprAmountProps {
  amount: number;
  className?: string;
  suffixClassName?: string;
  compact?: boolean;
  showSuffix?: boolean;
  signed?: boolean;
}

export function CsprAmount({
  amount,
  className,
  suffixClassName,
  compact = true,
  showSuffix = true,
  signed = false,
}: CsprAmountProps) {
  const display = signed
    ? `${amount > 0 ? "+" : amount < 0 ? "-" : ""}${formatCsprDisplay(Math.abs(amount), compact)}`
    : formatCsprDisplay(amount, compact);
  const full = formatCsprFull(amount);

  return (
    <span
      className={cn("font-mono tabular-nums", className)}
      title={`${full} CSPR`}
    >
      {display}
      {showSuffix && (
        <span className={cn("font-sans text-zinc-500", suffixClassName)}>
          {" "}
          CSPR
        </span>
      )}
    </span>
  );
}
