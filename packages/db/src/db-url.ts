import type { PoolConfig } from "pg";

function isSupabasePooler(url: string): boolean {
  return url.includes("supabase.com") || url.includes("pooler.supabase");
}

/** Supabase transaction pooler (6543) needs pgbouncer=true at runtime. */
export function getRuntimeDatabaseUrl(url: string): string {
  if (url.includes(":6543") && !url.includes("pgbouncer=true")) {
    const sep = url.includes("?") ? "&" : "?";
    return `${url}${sep}pgbouncer=true`;
  }
  return url;
}

/** pg.Pool options tuned for Supabase pooler (cold starts, connection limits). */
export function getPgPoolConfig(url: string): PoolConfig {
  const connectionString = getRuntimeDatabaseUrl(url);
  const supabase = isSupabasePooler(connectionString);
  return {
    connectionString,
    max: supabase ? 5 : 10,
    connectionTimeoutMillis: 30_000,
    idleTimeoutMillis: 20_000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
    ...(supabase ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

/** Schema push/migrate must use direct or session pooler (5432), not transaction pooler. */
export function getMigrationDatabaseUrl(): string {
  if (process.env.DIRECT_DATABASE_URL) {
    return process.env.DIRECT_DATABASE_URL;
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }
  if (url.includes(":6543")) {
    return url.replace(":6543", ":5432").replace(/[?&]pgbouncer=true/, "");
  }
  return url;
}
