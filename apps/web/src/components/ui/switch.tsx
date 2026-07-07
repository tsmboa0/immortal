"use client";

import { cn } from "@/lib/utils";

interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
}

export function Switch({ checked, onCheckedChange, disabled, id }: SwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 transition-colors",
        checked
          ? "border-[#F6B317]/60 bg-[#F6B317]/25"
          : "border-white/15 bg-white/[0.06]",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <span
        className={cn(
          "pointer-events-none block size-5 rounded-full shadow-md transition-transform",
          checked
            ? "translate-x-[1.35rem] bg-gradient-to-b from-[#FFD970] to-[#F6B317]"
            : "translate-x-0.5 bg-zinc-400",
        )}
      />
    </button>
  );
}
