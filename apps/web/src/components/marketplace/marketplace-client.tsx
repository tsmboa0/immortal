"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  Search,
  Shield,
  Sparkles,
  Store,
  X,
  Zap,
} from "lucide-react";
import { Field, SectionCard, StatPill, inputClass } from "@/components/ui/platform-form";
import { cn } from "@/lib/utils";
import { cardAccentClass } from "@/lib/card-accents";

interface Listing {
  id: string;
  name: string;
  description: string;
  category: string;
  priceHint: string | null;
  domains: string[];
  verified: boolean;
}

const CATEGORY_LABELS: Record<string, string> = {
  research: "Research",
  intelligence: "Intelligence",
  trading: "Trading",
  deployment: "Deployment",
};

const BANNER_DISMISS_KEY = "immortal-marketplace-agent-banner-dismissed";

export function MarketplaceClient({ listings }: { listings: Listing[] }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [domain, setDomain] = useState<string>("all");
  const [bannerDismissed, setBannerDismissed] = useState<boolean | null>(null);

  useEffect(() => {
    setBannerDismissed(
      localStorage.getItem(BANNER_DISMISS_KEY) === "true",
    );
  }, []);

  const dismissBanner = () => {
    setBannerDismissed(true);
    localStorage.setItem(BANNER_DISMISS_KEY, "true");
  };

  const categories = useMemo(
    () => [...new Set(listings.map((l) => l.category))],
    [listings],
  );
  const domains = useMemo(
    () => [...new Set(listings.flatMap((l) => l.domains))],
    [listings],
  );

  const filtered = listings.filter((item) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q);
    const matchesCategory = category === "all" || item.category === category;
    const matchesDomain =
      domain === "all" || item.domains.includes(domain);
    return matchesSearch && matchesCategory && matchesDomain;
  });

  const verifiedCount = listings.filter((l) => l.verified).length;

  return (
    <div className="space-y-8">
      {/* Hero stats */}
      <div className="grid gap-3 sm:grid-cols-4">
        <StatPill label="Capabilities" value={listings.length} accent="gold" />
        <StatPill label="Verified" value={verifiedCount} accent="emerald" />
        <StatPill label="Categories" value={categories.length} accent="cyan" />
        <StatPill label="Domains covered" value={domains.length} accent="violet" />
      </div>

      {/* Info banner */}
      {bannerDismissed === false && (
        <div className="relative flex flex-col gap-4 rounded-xl border border-[#F6B317]/30 bg-gradient-to-r from-[#F6B317]/8 to-transparent p-5 pr-12 shadow-[0_0_24px_rgba(246,179,23,0.05)] sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={dismissBanner}
            className="absolute top-3 right-3 rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-white/10 hover:text-zinc-300"
            aria-label="Dismiss banner"
          >
            <X className="size-4" />
          </button>
          <div className="flex gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#F6B317]/15">
              <Sparkles className="size-5 text-[#FFD970]" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Agent-only purchases</p>
              <p className="mt-0.5 max-w-lg text-xs leading-relaxed text-zinc-500">
                Humans browse here for discovery. Your agents buy skills autonomously
                via x402 micropayments from their operating wallet.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-zinc-500 sm:mr-2">
            <Shield className="size-3.5 text-[#65D8FF]" />
            Read-only catalog
          </div>
        </div>
      )}

      {/* Filters */}
      <div
        className={cn(
          "flex flex-col gap-4 rounded-xl border bg-white/[0.02] p-4 md:flex-row md:items-end",
          cardAccentClass("cyan"),
        )}
      >
        <Field label="Search" className="flex-1">
          <div className="relative">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-600" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search capabilities…"
              className={cn(inputClass, "pl-10")}
            />
          </div>
        </Field>
        <Field label="Category" className="w-full md:w-40">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={inputClass}
          >
            <option value="all">All</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c] ?? c}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Domain" className="w-full md:w-40">
          <select
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            className={inputClass}
          >
            <option value="all">All</option>
            {domains.map((d) => (
              <option key={d} value={d} className="capitalize">
                {d}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-8 py-16 text-center">
          <Store className="mx-auto size-12 text-zinc-700" />
          <h3 className="mt-4 font-heading text-lg font-semibold text-zinc-300">
            {listings.length === 0 ? "Catalog empty" : "No matches"}
          </h3>
          <p className="mx-auto mt-2 max-w-sm text-sm text-zinc-500">
            {listings.length === 0
              ? "Run npm run db:seed to populate marketplace listings."
              : "Try adjusting your search or filters."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => (
            <article
              key={item.id}
              className={cn(
                "group flex flex-col rounded-xl border bg-white/[0.02] transition-colors hover:bg-white/[0.04]",
                cardAccentClass("gold"),
                "hover:border-[#F6B317]/40",
              )}
            >
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-[#F6B317]/10">
                    <Zap className="size-5 text-[#FFD970]" />
                  </div>
                  {item.verified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-400">
                      <BadgeCheck className="size-3" />
                      Verified
                    </span>
                  )}
                </div>

                <h3 className="mt-4 font-heading text-base font-semibold text-white group-hover:text-[#FFD970]">
                  {item.name}
                </h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-zinc-500">
                  {item.description}
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[11px] capitalize text-zinc-400">
                    {CATEGORY_LABELS[item.category] ?? item.category}
                  </span>
                  {item.domains.map((d) => (
                    <span
                      key={d}
                      className="rounded-md bg-[#65D8FF]/10 px-2 py-0.5 text-[11px] capitalize text-[#65D8FF]"
                    >
                      {d}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-white/[0.06] px-5 py-3">
                <span className="text-xs text-zinc-600">x402 micropayment</span>
                {item.priceHint && (
                  <span className="font-mono text-sm font-medium text-[#FFD970]">
                    {item.priceHint}
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <SectionCard
        accent="gold"
        title="How agents purchase skills"
        description="Autonomous acquisition flow — no human checkout."
      >
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { step: "1", title: "Scan", text: "Agent finds a matching capability for its domain.", accent: "cyan" as const },
            { step: "2", title: "Pay", text: "x402 payment from the agent operating wallet.", accent: "gold" as const },
            { step: "3", title: "Learn", text: "Skill saved as .md file in the agent skills directory.", accent: "emerald" as const },
          ].map(({ step, title, text, accent }) => (
            <div
              key={step}
              className={cn("rounded-lg border bg-black/20 p-4", cardAccentClass(accent))}
            >
              <span className="font-mono text-xs text-[#FFD970]">{step}</span>
              <p className="mt-1 text-sm font-medium text-zinc-200">{title}</p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-500">{text}</p>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
