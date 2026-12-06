import { afterEach, describe, expect, it, vi } from "vitest";
import { assertDistributedRateLimit, checkAuthRateLimit, resetRateLimitStore } from "../rate-limit";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

function configure() {
  vi.stubEnv("AUTH_RATE_LIMIT_REDIS_URL", "https://redis.example.test");
  vi.stubEnv("AUTH_RATE_LIMIT_REDIS_TOKEN", "test-token");
}

describe("shared auth rate limiting", () => {
  it("uses an atomic expiring counter without sending the email in the key", async () => {
    configure();
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ result: [1, 60000] }) });
    vi.stubGlobal("fetch", fetcher);
    await assertDistributedRateLimit("login", "student@example.test");
    const command = JSON.parse(fetcher.mock.calls[0]![1].body);
    expect(command[0]).toBe("EVAL");
    expect(command[3]).not.toContain("student@example.test");
    expect(command[1]).toContain("PEXPIRE");
  });
  it("rejects attempts above the shared limit with a retry duration", async () => {
    configure();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ result: [6, 1200] }) }));
    await expect(assertDistributedRateLimit("login", "student@example.test"))
      .rejects.toMatchObject({ code: "RATE_LIMITED", details: { retryAfterSeconds: 2 } });
  });
  it("does not fall back to memory when the configured backend fails", async () => {
    configure();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(assertDistributedRateLimit("login", "student@example.test")).rejects.toThrow("temporarily unavailable");
  });
  it("requires credentials when shared limiting is mandatory", async () => {
    vi.stubEnv("AUTH_RATE_LIMIT_REQUIRE_SHARED", "true");
    vi.stubEnv("AUTH_RATE_LIMIT_REDIS_URL", "");
    vi.stubEnv("AUTH_RATE_LIMIT_REDIS_TOKEN", "");
    await expect(assertDistributedRateLimit("login", "student@example.test")).rejects.toThrow("not configured");
  });

  it("provides a local fixed-window fallback when shared Redis is not configured", async () => {
    resetRateLimitStore();
    vi.stubEnv("AUTH_RATE_LIMIT_REDIS_URL", "");
    vi.stubEnv("AUTH_RATE_LIMIT_REDIS_TOKEN", "");
    vi.stubEnv("AUTH_RATE_LIMIT_REQUIRE_SHARED", "false");
    await assertDistributedRateLimit("attendance-export-test", "teacher-1", { maxAttempts: 1, windowMs: 60_000 });
    await expect(assertDistributedRateLimit("attendance-export-test", "teacher-1", { maxAttempts: 1, windowMs: 60_000 }))
      .rejects.toMatchObject({ code: "RATE_LIMITED", details: { retryAfterSeconds: expect.any(Number) } });
    resetRateLimitStore();
  });

  it("fails closed at local capacity without evicting active keys", () => {
    resetRateLimitStore();
    const now = 1_800_000_000_000;
    for (let index = 0; index < 5_000; index += 1) {
      expect(checkAuthRateLimit(`capacity:${index}`, { maxAttempts: 2, windowMs: 60_000 }, now).allowed).toBe(true);
    }

    expect(checkAuthRateLimit("capacity:0", { maxAttempts: 2, windowMs: 60_000 }, now).allowed).toBe(true);
    expect(checkAuthRateLimit("capacity:overflow", { maxAttempts: 2, windowMs: 60_000 }, now))
      .toMatchObject({ allowed: false, remaining: 0, retryAfterSeconds: 60 });
    resetRateLimitStore();
  });
});
