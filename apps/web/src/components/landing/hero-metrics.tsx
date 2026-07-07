const metrics = [
  { label: "Agent uptime", value: "24/7" },
  { label: "Trust layer", value: "Casper" },
  { label: "Payments", value: "x402" },
  { label: "Workforce", value: "Human" },
  { label: "Cycles", value: "∞" },
];

export function HeroMetrics() {
  return (
    <div className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-10">
      <p className="mb-3 text-center text-sm font-semibold tracking-[0.2em] text-[#F6B317]/80 uppercase">
        Live platform
      </p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {metrics.map((m) => (
          <li
            key={m.label}
            className="rounded-xl border-2 border-[#F6B317]/15 bg-[#0a0a0a]/80 px-4 py-4 backdrop-blur-md"
          >
            <p className="text-xs font-medium tracking-wider text-zinc-500 uppercase sm:text-sm">
              {m.label}
            </p>
            <p className="mt-1 font-heading text-2xl font-bold text-[#FFD970] sm:text-3xl">
              {m.value}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
