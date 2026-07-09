import dotenv from "dotenv";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { PrismaClient } from "../generated/prisma/client";
import { getPgPoolConfig } from "./db-url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");
dotenv.config({ path: path.join(repoRoot, ".env") });
dotenv.config({ path: path.join(repoRoot, ".env.registry") });
dotenv.config({ path: path.join(repoRoot, "apps/web/.env.local") });

const connectionStringRaw = process.env.DATABASE_URL;
if (!connectionStringRaw) {
  throw new Error(
    "DATABASE_URL is not set. Add it to .env or apps/web/.env.local",
  );
}

/** Bust the dev global cache when schema.prisma changes. */
function prismaGlobalKey(): string {
  const schemaPath = path.join(__dirname, "../prisma/schema.prisma");
  try {
    const hash = crypto
      .createHash("md5")
      .update(fs.readFileSync(schemaPath))
      .digest("hex")
      .slice(0, 12);
    return `__immortal_prisma_${hash}`;
  } catch {
    return "__immortal_prisma";
  }
}

type PrismaGlobal = typeof globalThis & Record<string, PrismaClient | undefined>;

function createPrismaClient() {
  const pool = new pg.Pool(getPgPoolConfig(connectionStringRaw!));
  const adapter = new PrismaPg(pool);
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

function getPrismaClient(): PrismaClient {
  const key = prismaGlobalKey();
  const globalForPrisma = globalThis as PrismaGlobal;
  if (globalForPrisma[key]) {
    return globalForPrisma[key]!;
  }
  const client = createPrismaClient();
  if (process.env.NODE_ENV !== "production") {
    globalForPrisma[key] = client;
  }
  return client;
}

export const prisma = getPrismaClient();

export * from "../generated/prisma/client";

export const MODE_CYCLES_PER_DAY: Record<string, number> = {
  AGGRESSIVE: 67,
  MODERATE: 28,
  CONSERVATIVE: 19,
};

export const MIN_CREDITS = 100;
export const AUTO_TOPUP_THRESHOLD = 500;
export const CREDITS_PER_CSPR = 10_000;
export const CSPR_MOTES = BigInt(1_000_000_000);
/** Minimum CSPR kept in the operating wallet (gas + trading headroom). */
export const DEFAULT_OPERATING_RESERVE_CSPR = 500;
export const DEFAULT_OPERATING_RESERVE_MOTES =
  CSPR_MOTES * BigInt(DEFAULT_OPERATING_RESERVE_CSPR);
/** Max CSPR spend per single on-chain action (swap, purchase, etc.). */
export const DEFAULT_SPEND_CAP_PER_ACTION_CSPR = 1000;
export const DEFAULT_SPEND_CAP_PER_ACTION_MOTES =
  CSPR_MOTES * BigInt(DEFAULT_SPEND_CAP_PER_ACTION_CSPR);
