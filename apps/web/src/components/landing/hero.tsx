import Link from "next/link";
import { HeroArtwork } from "@/components/landing/hero-artwork";
import { DeployAgentButton } from "@/components/landing/deploy-agent-button";
import { cn } from "@/lib/utils";

const metrics = [
  { label: "Network", value: "Casper" },
  { label: "Runtime", value: "24/7" },
  { label: "Payments", value: "x402" },
  { label: "Workforce", value: "Human" },
];

export function Hero() {
  return (
    <section className="relative min-h-screen overflow-hidden bg-[#050505]">
      <HeroArtwork />

      <div className="relative z-10 flex min-h-screen flex-col items-center justify-center px-6 pt-24 pb-32">
        <div className="mx-auto w-full max-w-3xl text-center">
          <p className="mb-6 text-sm font-semibold tracking-[0.25em] text-[#FFD970]/80 uppercase md:text-base">
            Autonomous agents on Casper
          </p>

          <h1 className="font-heading text-[2.5rem] leading-[1.05] font-semibold tracking-tight text-white sm:text-5xl md:text-6xl lg:text-[4.5rem]">
            Deploy AI Workers
            <span className="mt-1 block bg-gradient-to-r from-[#FFD970] via-[#F6B317] to-[#FFD970] bg-clip-text text-transparent">
              that never die.
            </span>
          </h1>

          <p className="mx-auto mt-8 max-w-2xl text-lg leading-relaxed text-zinc-300 md:text-xl md:leading-relaxed">
          Agents that earn on Casper, pay for their own compute, buy & sell skills, and even hire humans for real-world tasks without you babysitting them.


          </p>

          <div className="mt-12 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <DeployAgentButton />
            <Link
              href="/marketplace"
              className={cn(
                "inline-flex h-14 min-w-[220px] items-center justify-center rounded-xl px-10 text-lg font-bold",
                "border-2 border-[#F6B317]/40 bg-[#050505]/60 text-[#FFD970]",
                "backdrop-blur-sm transition-all hover:border-[#FFD970]/60 hover:bg-[#F6B317]/10",
              )}
            >
              Browse Marketplace
            </Link>
          </div>
        </div>

        {/* Live metrics strip */}
        <div className="absolute inset-x-0 bottom-8 px-6">
          <p className="mb-4 text-center text-xs font-semibold tracking-[0.2em] text-[#65D8FF]/70 uppercase">
            Platform
          </p>
          <ul className="mx-auto grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4">
            {metrics.map((m) => (
              <li
                key={m.label}
                className="rounded-2xl border border-white/10 bg-[#050505]/70 px-5 py-4 text-center backdrop-blur-md"
              >
                <p className="text-xs font-medium tracking-wider text-zinc-500 uppercase md:text-sm">
                  {m.label}
                </p>
                <p className="mt-1 font-heading text-xl font-bold text-[#FFD970] md:text-2xl">
                  {m.value}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
