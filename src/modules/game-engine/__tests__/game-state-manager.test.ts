import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GameStateManager } from "../managers/GameStateManager";

const spawn = { playerX: 96, playerY: 192, activeQuestId: null };
const fetchState = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchState);
  fetchState.mockReset().mockResolvedValue(new Response());
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("ignores idle and small movement and sends only the latest meaningful checkpoint", async () => {
  const manager = new GameStateManager("world", "player", spawn);
  manager.checkpoint({ ...spawn, playerX: 150 });
  vi.advanceTimersByTime(15_000);
  manager.checkpoint({ ...spawn, playerX: 98 });
  expect(fetchState).not.toHaveBeenCalled();
  manager.checkpoint({ ...spawn, playerX: 170 });
  await vi.advanceTimersByTimeAsync(15_000);
  manager.checkpoint({ ...spawn, playerX: 170 });
  await manager.flush({ ...spawn, playerX: 170 });
  expect(fetchState).toHaveBeenCalledTimes(1);
});

it("serializes an exit flush behind a pending checkpoint and sends the latest position once", async () => {
  const manager = new GameStateManager("world", "player", spawn);
  let finish!: (response: Response) => void;
  fetchState.mockReturnValueOnce(new Promise<Response>((resolve) => { finish = resolve; }));
  vi.advanceTimersByTime(15_000);
  manager.checkpoint({ ...spawn, playerX: 160 });
  const exit = manager.flush({ ...spawn, playerX: 175 });
  const hidden = manager.flush({ ...spawn, playerX: 175 });
  expect(fetchState).toHaveBeenCalledTimes(1);
  finish(new Response());
  await Promise.all([exit, hidden]);
  expect(fetchState).toHaveBeenCalledTimes(2);
  expect(fetchState.mock.calls[1]?.[1]).toMatchObject({
    keepalive: true,
    body: JSON.stringify({ worldId: "world", ...spawn, playerX: 175 }),
  });
});

it("does not acknowledge an HTTP failure and retries the checkpoint on flush", async () => {
  const manager = new GameStateManager("world", "player", spawn);
  fetchState.mockResolvedValueOnce(new Response(null, { status: 503 }));
  const next = { ...spawn, playerX: 108 };
  await manager.flush(next);
  await manager.flush(next);
  await manager.flush(next);
  expect(fetchState).toHaveBeenCalledTimes(2);
});

it("stops scheduled and exit saves when world access is rejected", async () => {
  const manager = new GameStateManager("world", "player", spawn);
  fetchState.mockResolvedValueOnce(new Response(null, { status: 403 }));
  await manager.flush({ ...spawn, playerX: 160 });
  vi.advanceTimersByTime(30_000);
  manager.checkpoint({ ...spawn, playerX: 220 });
  await manager.flush({ ...spawn, playerX: 240 });
  expect(fetchState).toHaveBeenCalledTimes(1);
});

it("does not save fresh progress after an unauthorized load", async () => {
  const manager = new GameStateManager("world", "player", spawn);
  fetchState.mockResolvedValueOnce(new Response(null, { status: 401 }));
  expect(await manager.load()).toBeNull();
  await manager.flush({ ...spawn, playerX: 220 });
  expect(fetchState).toHaveBeenCalledTimes(1);
  expect(localStorage.length).toBe(0);
});
