"use client";

import { cn } from "@/lib/utils";
import {
  cardAccentClass,
  resolveCardAccent,
  type CardAccent,
} from "@/lib/card-accents";

interface TabsProps {
  tabs: { id: string; label: string; icon?: React.ReactNode }[];
  active: string;
  onChange: (id: string) => void;
  className?: string;
}

export function Tabs({ tabs, active, onChange, className }: TabsProps) {
  return (
    <div
      className={cn(
        "inline-flex rounded-lg border border-white/10 bg-white/[0.03] p-1",
        className,
      )}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={cn(
            "flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors",
            active === tab.id
              ? "bg-[#F6B317]/15 text-[#FFD970] shadow-sm ring-1 ring-[#F6B317]/25"
              : "text-zinc-500 hover:text-zinc-300",
          )}
        >
          {tab.icon}
          {tab.label}
        </button>
      ))}
    </div>
  );
}

interface FieldProps {
  label: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
  /** stack: label above control; inline: label left, control right on sm+ */
  layout?: "stack" | "inline";
  controlClassName?: string;
}

export function Field({
  label,
  description,
  children,
  className,
  layout = "stack",
  controlClassName,
}: FieldProps) {
  if (layout === "inline") {
    return (
      <div
        className={cn(
          "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6",
          className,
        )}
      >
        <div className="min-w-0 flex-1">
          <label className="text-sm font-medium text-zinc-200">{label}</label>
          {description && (
            <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
              {description}
            </p>
          )}
        </div>
        <div
          className={cn(
            "w-full shrink-0 sm:w-auto sm:max-w-[14rem]",
            controlClassName,
          )}
        >
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className={cn("space-y-2", className)}>
      <div>
        <label className="text-sm font-medium text-zinc-200">{label}</label>
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
            {description}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

export const inputClass =
  "w-full rounded-lg border border-white/12 bg-white/[0.04] px-4 py-2.5 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-[#F6B317]/45 focus:ring-2 focus:ring-[#F6B317]/15";

export const selectClass =
  "w-full rounded-lg border border-white/12 bg-[#0c0c0e] px-4 py-2.5 text-sm text-white outline-none focus:border-[#F6B317]/45 focus:ring-2 focus:ring-[#F6B317]/15";

/** Select/input that only grows to content width on sm+ (use inside inline Field). */
export const compactControlClass = "w-full sm:w-auto sm:min-w-[10rem]";

export function SectionCard({
  title,
  description,
  children,
  className,
  accent,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
  accent?: CardAccent;
}) {
  return (
    <section
      className={cn(
        "rounded-xl border bg-white/[0.02] p-5 md:p-6",
        cardAccentClass(accent),
        className,
      )}
    >
      <div className="mb-5 border-b border-white/[0.06] pb-4">
        <h2 className="font-heading text-base font-semibold text-white md:text-lg">
          {title}
        </h2>
        {description && (
          <p className="mt-1 text-xs leading-relaxed text-zinc-500 md:text-sm">
            {description}
          </p>
        )}
      </div>
      {children}
    </section>
  );
}

export function StatPill({
  label,
  value,
  accent,
}: {
  label: string;
  value: string | number;
  accent?: CardAccent | boolean;
}) {
  const accentColor = resolveCardAccent(accent);

  return (
    <div
      className={cn(
        "rounded-lg border bg-white/[0.03] px-4 py-3",
        cardAccentClass(accentColor),
      )}
    >
      <p className="text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
        {label}
      </p>
      <p
        className={cn(
          "mt-1 font-heading text-xl font-semibold",
          accentColor === "gold" || accent === true
            ? "text-[#FFD970]"
            : accentColor === "cyan"
              ? "text-[#65D8FF]"
              : accentColor === "emerald"
                ? "text-emerald-400"
                : accentColor === "violet"
                  ? "text-violet-300"
                  : "text-white",
        )}
      >
        {value}
      </p>
    </div>
  );
}
