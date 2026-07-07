export const CARD_ACCENT_BORDERS = {
  gold: "border-[#F6B317]/30 shadow-[0_0_24px_rgba(246,179,23,0.05)]",
  cyan: "border-[#65D8FF]/30 shadow-[0_0_24px_rgba(101,216,255,0.05)]",
  emerald: "border-emerald-400/30 shadow-[0_0_24px_rgba(52,211,153,0.05)]",
  violet: "border-violet-400/30 shadow-[0_0_24px_rgba(167,139,250,0.05)]",
} as const;

export type CardAccent = keyof typeof CARD_ACCENT_BORDERS;

export function resolveCardAccent(accent?: CardAccent | boolean): CardAccent | undefined {
  if (accent === true) return "gold";
  if (accent === false || accent === undefined) return undefined;
  return accent;
}

export function cardAccentClass(accent?: CardAccent | boolean) {
  const resolved = resolveCardAccent(accent);
  return resolved ? CARD_ACCENT_BORDERS[resolved] : "border-white/[0.08]";
}
