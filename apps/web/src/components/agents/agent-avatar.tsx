"use client";

import { cn } from "@/lib/utils";

function agentInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "?";
  return trimmed.charAt(0).toUpperCase();
}

const SIZE_CLASSES = {
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-11 text-base",
} as const;

export function AgentAvatar({
  name,
  profileImageUrl,
  size = "md",
  className,
}: {
  name: string;
  profileImageUrl?: string | null;
  size?: keyof typeof SIZE_CLASSES;
  className?: string;
}) {
  const sizeClass = SIZE_CLASSES[size];

  if (profileImageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={profileImageUrl}
        alt=""
        className={cn(
          "shrink-0 rounded-full object-cover ring-1 ring-white/10",
          sizeClass,
          className,
        )}
      />
    );
  }

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#FFD970] to-[#F6B317] font-semibold text-[#050505] ring-1 ring-[#F6B317]/30",
        sizeClass,
        className,
      )}
      aria-hidden
    >
      {agentInitial(name)}
    </span>
  );
}
