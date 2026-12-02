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
  while (store.size >= MAX_RATE_LIMIT_KEYS) {
    const oldestKey = store.keys().next().value;
    if (!oldestKey) break;
    store.delete(oldestKey);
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
      "FORBIDDEN",
      `Too many attempts. Please wait ${result.retryAfterSeconds} seconds before trying again.`
    );
  }
}

export function resetRateLimitStore(): void {
  store.clear();
}
