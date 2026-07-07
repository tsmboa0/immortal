import Image from "next/image";

export function HeroArtwork() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {/* Atmospheric base */}
      <div className="absolute inset-0 bg-[#050505]" />

      {/* Neural grid */}
      <div
        className="absolute inset-0 opacity-[0.22] [background-image:linear-gradient(rgba(101,216,255,0.07)_1px,transparent_1px),linear-gradient(90deg,rgba(101,216,255,0.07)_1px,transparent_1px)] [background-size:72px_72px] [mask-image:radial-gradient(ellipse_90%_80%_at_50%_50%,black_20%,transparent_85%)]"
      />

      {/* Soft fog layers */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_120%_80%_at_50%_100%,rgba(5,5,5,0.9),transparent_55%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_20%_50%,rgba(246,179,23,0.06),transparent_60%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_80%_50%,rgba(101,216,255,0.05),transparent_60%)]" />

      {/* Infinity halo — center contact point */}
      <div className="absolute top-[42%] left-1/2 size-[min(42vw,520px)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#F6B317]/20 bg-[radial-gradient(circle,rgba(246,179,23,0.12)_0%,transparent_68%)] shadow-[0_0_120px_40px_rgba(246,179,23,0.08)]" />
      <div className="absolute top-[42%] left-1/2 size-[min(28vw,340px)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#FFD970]/15 opacity-60" />

      {/* Main artwork — extends beyond viewport */}
      <div className="absolute -inset-[12%]">
        <Image
          src="/robot_claw_hand.png"
          alt=""
          fill
          priority
          className="object-cover object-center opacity-[0.92] [filter:drop-shadow(0_0_100px_rgba(101,216,255,0.12))]"
          sizes="100vw"
        />
      </div>

      {/* Center typography zone — keeps middle 40–45% clean */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_42%_48%_at_50%_44%,#050505_0%,rgba(5,5,5,0.88)_45%,transparent_72%)]" />

      {/* Edge vignette for cinematic depth */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_100%_100%_at_50%_50%,transparent_40%,#050505_100%)] opacity-80" />

      {/* Floating particles */}
      {Array.from({ length: 24 }).map((_, i) => (
        <span
          key={i}
          className="absolute size-1 rounded-full bg-[#FFD970]/40 animate-pulse"
          style={{
            left: `${8 + ((i * 17) % 84)}%`,
            top: `${12 + ((i * 23) % 76)}%`,
            animationDelay: `${(i % 6) * 0.7}s`,
            animationDuration: `${2.5 + (i % 4)}s`,
          }}
        />
      ))}
      {Array.from({ length: 12 }).map((_, i) => (
        <span
          key={`c-${i}`}
          className="absolute size-0.5 rounded-full bg-[#65D8FF]/50 animate-pulse"
          style={{
            left: `${5 + ((i * 29) % 90)}%`,
            top: `${20 + ((i * 31) % 70)}%`,
            animationDelay: `${(i % 5) * 0.5}s`,
            animationDuration: `${3 + (i % 3)}s`,
          }}
        />
      ))}
    </div>
  );
}
