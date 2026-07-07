import { Hero } from "@/components/landing/hero";
import { Navbar } from "@/components/landing/navbar";

export default function HomePage() {
  return (
    <main className="relative bg-[#050505] text-foreground">
      <Navbar />
      <Hero />
      {/* <section
        id="how-it-works"
        className="relative border-t border-white/[0.06] bg-[#050505] px-6 py-24"
      >
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="font-heading text-3xl font-bold text-white md:text-4xl">
            How it works
          </h2>
          <p className="mt-6 text-lg leading-relaxed text-zinc-300 md:text-xl">
            Define the mission, guardrails, and domain. Link Telegram for
            approvals. Your agent observes, finds opportunities, executes, and
            learns — repeating on Casper, funded by its own treasury.
          </p>
        </div>
      </section> */}
    </main>
  );
}
