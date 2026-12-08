import type { SavedPlayerState } from "../types";

const CHECKPOINT_INTERVAL_MS = 15_000;
const CHECKPOINT_DISTANCE = 32;

function sameState(left: SavedPlayerState, right: SavedPlayerState): boolean {
  return left.playerX === right.playerX && left.playerY === right.playerY
    && left.activeQuestId === right.activeQuestId;
}

function normalize(state: SavedPlayerState): SavedPlayerState {
  const coordinate = (value: number) => Math.min(10_000, Math.max(0, Math.round(value)));
  return { ...state, playerX: coordinate(state.playerX), playerY: coordinate(state.playerY) };
}

export class GameStateManager {
  private readonly storageKey: string;
  private baseline: SavedPlayerState;
  private latest: SavedPlayerState;
  private inFlight: Promise<void> | null = null;
  private nextCheckpointAt = 0;
  private needsSync = false;
  private accessDenied = false;

  constructor(private readonly worldId: string, playerId: string, spawn: SavedPlayerState) {
    this.storageKey = `questlearn_world_state_${playerId}_${worldId}`;
    this.baseline = normalize(spawn);
    this.latest = this.baseline;
    this.nextCheckpointAt = Date.now() + CHECKPOINT_INTERVAL_MS;
  }

  async load(): Promise<SavedPlayerState | null> {
    const local = this.readLocal();
    try {
      const response = await fetch(
        `/api/game-engine/state?worldId=${encodeURIComponent(this.worldId)}`,
        { cache: "no-store", signal: AbortSignal.timeout(5_000) },
      );
      if (response.ok) {
        const { state } = await response.json();
        if (state) {
          const remote = {
            playerX: state.player_x,
            playerY: state.player_y,
            activeQuestId: state.active_quest_id,
          };
          if (!local || sameState(local.state, remote) || Date.parse(state.updated_at) >= local.savedAt) {
            return remote;
          }
        }
      } else if (response.status === 401 || response.status === 403) {
        this.accessDenied = true;
        return null;
      }
    } catch {
      // Offline play can restore the browser's last checkpoint.
    }
    this.needsSync = local !== null;
    return local?.state ?? null;
  }

  useBaseline(state: SavedPlayerState): void {
    if (this.inFlight || !sameState(this.latest, this.baseline)) return;
    this.baseline = normalize(state);
    this.latest = this.baseline;
  }

  checkpoint(state: SavedPlayerState): void {
    if (this.accessDenied) return;
    this.updateLatest(state);
    if (this.inFlight || Date.now() < this.nextCheckpointAt) return;
    const distance = Math.hypot(this.latest.playerX - this.baseline.playerX, this.latest.playerY - this.baseline.playerY);
    if (this.needsSync || distance >= CHECKPOINT_DISTANCE || this.latest.activeQuestId !== this.baseline.activeQuestId) {
      void this.send(this.latest);
    }
  }

  async flush(state: SavedPlayerState): Promise<void> {
    if (this.accessDenied) return;
    this.updateLatest(state);
    if (!this.needsSync && sameState(this.latest, this.baseline) && !this.inFlight) return;
    this.store(this.latest);
    const requested = this.latest;
    const pending = this.inFlight;
    if (pending) await pending;
    if (this.accessDenied || requested !== this.latest || this.inFlight
      || (!this.needsSync && sameState(requested, this.baseline))) return;
    await this.send(requested);
  }

  private updateLatest(state: SavedPlayerState): void {
    const next = normalize(state);
    if (!sameState(next, this.latest)) this.latest = next;
  }

  private readLocal(): { state: SavedPlayerState; savedAt: number } | null {
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      const checkpoint = raw ? JSON.parse(raw) : null;
      const state = checkpoint?.state;
      if (!state || !Number.isFinite(state.playerX) || !Number.isFinite(state.playerY)
        || !Number.isFinite(checkpoint.savedAt)) return null;
      return { state, savedAt: checkpoint.savedAt };
    } catch {
      return null;
    }
  }

  private store(state: SavedPlayerState): void {
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify({ state, savedAt: Date.now() }));
    } catch {
      // Remote saves still work when browser storage is unavailable.
    }
  }

  private send(state: SavedPlayerState): Promise<void> {
    this.store(state);
    this.nextCheckpointAt = Date.now() + CHECKPOINT_INTERVAL_MS;
    this.inFlight = this.persist(state).finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async persist(state: SavedPlayerState): Promise<void> {
    try {
      const response = await fetch("/api/game-engine/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ worldId: this.worldId, ...state }),
        keepalive: true,
        signal: AbortSignal.timeout(8_000),
      });
      if (response.status === 401 || response.status === 403) {
        this.accessDenied = true;
      } else if (response.ok) {
        this.baseline = state;
        this.needsSync = false;
      }
    } catch {
      // Keep the browser checkpoint and retry on the next interval or flush.
    }
  }
}
