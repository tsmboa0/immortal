import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { rateLimit } from "@/lib/rate-limit";

export function middleware(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/")) {
    const ip = request.headers.get("x-forwarded-for") ?? "anon";
    const limited = rateLimit(request, ip);
    if (limited) return limited;
  }
  return NextResponse.next();
}

export const config = {
  matcher: "/api/:path*",
};
