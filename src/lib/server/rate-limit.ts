import { Pool } from "pg";
import {
  RateLimiterAbstract,
  RateLimiterMemory,
  RateLimiterPostgres,
  type RateLimiterRes,
} from "rate-limiter-flexible";
import { env } from "../env";

declare global {
  var __shortboxRateLimitPool__: Pool | undefined;
}

export type HeaderSource = {
  headers: Pick<Headers, "get">;
};

export type CreateRateLimiterOptions = {
  keyPrefix: string;
  points: number;
  duration: number;
  blockDuration?: number;
  storeClient?: unknown;
  storeType?: string;
  tableName?: string;
  schemaName?: string;
  clearExpiredByTimeout?: boolean;
  usePostgres?: boolean;
};

/**
 * Extracts the client IP address from `x-forwarded-for` or `x-real-ip` headers.
 */
export function extractClientIp(request: HeaderSource): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * Converts `msBeforeNext` from rate-limiter-flexible into a positive Retry-After value in seconds.
 */
export function toRetryAfterSeconds(msBeforeNext: number | undefined): number {
  if (!msBeforeNext || msBeforeNext <= 0) return 1;
  return Math.max(1, Math.ceil(msBeforeNext / 1000));
}

/**
 * Type-guards an unknown error as a `RateLimiterRes` rejection payload.
 */
export function asRateLimiterRes(error: unknown): RateLimiterRes | null {
  if (!error || typeof error !== "object") return null;
  if (!("msBeforeNext" in error) || !("remainingPoints" in error)) return null;
  return error as RateLimiterRes;
}

function getOrCreateRateLimitPool(): Pool | null {
  if (!env.DATABASE_URL) return null;
  if (!globalThis.__shortboxRateLimitPool__) {
    globalThis.__shortboxRateLimitPool__ = new Pool({
      connectionString: env.DATABASE_URL,
      allowExitOnIdle: env.NODE_ENV !== "production",
    });
  }
  return globalThis.__shortboxRateLimitPool__;
}

/**
 * Creates a rate limiter backed by PostgreSQL in runtime environments with a database URL,
 * falling back to an in-memory limiter in tests or when the database store is unavailable.
 */
export function createRateLimiter(options: CreateRateLimiterOptions): RateLimiterAbstract {
  const memoryLimiter = new RateLimiterMemory({
    keyPrefix: options.keyPrefix,
    points: options.points,
    duration: options.duration,
    blockDuration: options.blockDuration,
  });

  const shouldUsePostgres =
    options.usePostgres ??
    (env.NODE_ENV !== "test" && Boolean(env.DATABASE_URL || options.storeClient));

  if (!shouldUsePostgres) {
    return memoryLimiter;
  }

  const storeClient = options.storeClient ?? getOrCreateRateLimitPool();
  if (!storeClient) {
    return memoryLimiter;
  }

  try {
    return new RateLimiterPostgres(
      {
        storeClient,
        storeType: options.storeType ?? "pool",
        keyPrefix: options.keyPrefix,
        points: options.points,
        duration: options.duration,
        blockDuration: options.blockDuration,
        tableName: options.tableName ?? "rate_limits",
        schemaName: options.schemaName ?? "shortbox",
        clearExpiredByTimeout: options.clearExpiredByTimeout ?? env.NODE_ENV !== "test",
        insuranceLimiter: memoryLimiter,
      },
      (err) => {
        if (err) {
          process.stderr.write(
            `RateLimiterPostgres init warning (${options.keyPrefix}): ${err.message}\n`
          );
        }
      }
    );
  } catch {
    return memoryLimiter;
  }
}
