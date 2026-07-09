export interface RequestMeta {
  ip: string | null;
  location: string | null;
}

function firstHeader(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.split(",")[0]?.trim();
  return trimmed || null;
}

/** Best-effort IP and location from reverse-proxy / edge headers. */
export function extractRequestMeta(request: Request): RequestMeta {
  const ip =
    firstHeader(request.headers.get("x-forwarded-for")) ??
    firstHeader(request.headers.get("x-real-ip")) ??
    firstHeader(request.headers.get("cf-connecting-ip"));

  const city =
    request.headers.get("x-vercel-ip-city") ??
    request.headers.get("cf-ipcity");
  const region =
    request.headers.get("x-vercel-ip-country-region") ??
    request.headers.get("cf-region");
  const country =
    request.headers.get("x-vercel-ip-country") ??
    request.headers.get("cf-ipcountry");

  const locationParts = [city, region, country].filter(Boolean);
  const location =
    locationParts.length > 0 ? locationParts.join(", ") : null;

  return { ip, location };
}
