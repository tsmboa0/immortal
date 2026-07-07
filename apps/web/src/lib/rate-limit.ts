import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const rateMap = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 120;

export function rateLimit(request: NextRequest, key = "global") {
  const now = Date.now();
  const entry = rateMap.get(key) ?? { count: 0, resetAt: now + WINDOW_MS };

  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + WINDOW_MS;
  }

  entry.count += 1;
  rateMap.set(key, entry);

  if (entry.count > MAX_REQUESTS) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  return null;
}
