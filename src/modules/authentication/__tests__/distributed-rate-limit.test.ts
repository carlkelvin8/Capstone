import { afterEach, describe, expect, it, vi } from "vitest";
import { assertDistributedAuthRateLimit } from "../rate-limit";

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
    await assertDistributedAuthRateLimit("login", "student@example.test");
    const command = JSON.parse(fetcher.mock.calls[0]![1].body);
    expect(command[0]).toBe("EVAL");
    expect(command[3]).not.toContain("student@example.test");
    expect(command[1]).toContain("PEXPIRE");
  });
  it("rejects attempts above the shared limit", async () => {
    configure();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ result: [6, 1200] }) }));
    await expect(assertDistributedAuthRateLimit("login", "student@example.test")).rejects.toThrow("wait 2 seconds");
  });
  it("does not fall back to memory when the configured backend fails", async () => {
    configure();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(assertDistributedAuthRateLimit("login", "student@example.test")).rejects.toThrow("temporarily unavailable");
  });
  it("requires credentials when shared limiting is mandatory", async () => {
    vi.stubEnv("AUTH_RATE_LIMIT_REQUIRE_SHARED", "true");
    vi.stubEnv("AUTH_RATE_LIMIT_REDIS_URL", "");
    vi.stubEnv("AUTH_RATE_LIMIT_REDIS_TOKEN", "");
    await expect(assertDistributedAuthRateLimit("login", "student@example.test")).rejects.toThrow("not configured");
  });
});
