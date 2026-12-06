import { AppError } from "@/shared/errors/app-error";

interface RateLimitEntry {
  timestamps: number[];
  windowMs: number;
}

const MAX_RATE_LIMIT_KEYS = 5000;
const store = new Map<string, RateLimitEntry>();

export interface RateLimitConfig {
  maxAttempts: number;
  windowMs: number;
}

function pruneStoreIfNeeded(now: number): void {
  if (store.size < MAX_RATE_LIMIT_KEYS) return;
  for (const [k, entry] of store.entries()) {
    const active = entry.timestamps.filter((ts) => ts > now - entry.windowMs);
    if (active.length === 0) {
      store.delete(k);
    }
  }
}

export function checkAuthRateLimit(
  key: string,
  config: RateLimitConfig = { maxAttempts: 5, windowMs: 60_000 },
  now: number = Date.now()
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  pruneStoreIfNeeded(now);
  const cutoff = now - config.windowMs;
  const entry = store.get(key);
  const activeTimestamps = (entry?.timestamps ?? []).filter((ts) => ts > cutoff);

  // Keep the fallback bounded without evicting active limits. Evicting active
  // keys at capacity would let a stream of new identifiers bypass a limit.
  if (!entry && store.size >= MAX_RATE_LIMIT_KEYS) {
    let earliestExpiry = Number.POSITIVE_INFINITY;
    for (const candidate of store.values()) {
      for (const timestamp of candidate.timestamps) {
        earliestExpiry = Math.min(earliestExpiry, timestamp + candidate.windowMs);
      }
    }
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Number.isFinite(earliestExpiry)
        ? Math.max(1, Math.ceil((earliestExpiry - now) / 1000))
        : 1,
    };
  }

  if (activeTimestamps.length >= config.maxAttempts) {
    const oldestActive = activeTimestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldestActive + config.windowMs - now) / 1000)
    );
    store.set(key, { timestamps: activeTimestamps, windowMs: config.windowMs });
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  activeTimestamps.push(now);
  store.set(key, { timestamps: activeTimestamps, windowMs: config.windowMs });
  return {
    allowed: true,
    remaining: Math.max(0, config.maxAttempts - activeTimestamps.length),
    retryAfterSeconds: 0,
  };
}

export function assertAuthRateLimit(
  scope: string,
  identifier: string,
  config?: RateLimitConfig
): void {
  const normalizedKey = `${scope}:${identifier.trim().toLowerCase()}`;
  const result = checkAuthRateLimit(normalizedKey, config);
  if (!result.allowed) {
    throw new AppError(
      "RATE_LIMITED",
      `Too many attempts. Please wait ${result.retryAfterSeconds} seconds before trying again.`,
      { retryAfterSeconds: result.retryAfterSeconds }
    );
  }
}

export function resetRateLimitStore(): void {
  store.clear();
}

/** Shared fixed-window limiter when a Redis REST backend is configured. */
export async function assertDistributedRateLimit(
  scope: string,
  identifier: string,
  config: RateLimitConfig = { maxAttempts: 5, windowMs: 60_000 }
): Promise<void> {
  const url = process.env.AUTH_RATE_LIMIT_REDIS_URL;
  const token = process.env.AUTH_RATE_LIMIT_REDIS_TOKEN;
  if (!url && !token && process.env.AUTH_RATE_LIMIT_REQUIRE_SHARED !== "true") {
    assertAuthRateLimit(scope, identifier, config);
    return;
  }
  if (!url || !token || !url.startsWith("https://")) {
    throw new AppError("CONFIGURATION_ERROR", "Request protection is not configured. Contact an administrator.");
  }
  const { createHash } = await import("node:crypto");
  const key = `questlearn:auth:${createHash("sha256").update(`${scope}:${identifier.trim().toLowerCase()}`).digest("hex")}`;
  // Increment and set expiration atomically; a failed request never falls back
  // to a weaker per-process counter.
  const script = "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end; return {n,redis.call('PTTL',KEYS[1])}";
  let result: unknown;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(["EVAL", script, "1", key, String(config.windowMs)]),
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error("Rate limiter unavailable");
    const data = await response.json() as { result?: unknown };
    result = data.result;
    if (!Array.isArray(result) || result.length !== 2 || !result.every(Number.isFinite)) throw new Error("Invalid rate limiter response");
  } catch {
    throw new AppError("CONFIGURATION_ERROR", "Request protection is temporarily unavailable. Please try again shortly.");
  }
  const [count, ttl] = result as number[];
  if (count! > config.maxAttempts) {
    const retryAfterSeconds = Math.max(1, Math.ceil(ttl! / 1000));
    throw new AppError(
      "RATE_LIMITED",
      `Too many attempts. Please wait ${retryAfterSeconds} seconds before trying again.`,
      { retryAfterSeconds }
    );
  }
}

/** Backward-compatible name for authentication callers. */
export const assertDistributedAuthRateLimit = assertDistributedRateLimit;
