import type { SavedPlayerState } from "../types";

const STORAGE_PREFIX = "questlearn_world_state_";

export class GameStateManager {
  constructor(private readonly worldId: string) {}

  async load(): Promise<SavedPlayerState | null> {
    try {
      const res = await fetch(
        `/api/game-engine/state?worldId=${encodeURIComponent(this.worldId)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          state?: {
            player_x: number;
            player_y: number;
            active_quest_id: string | null;
          } | null;
        };
        if (json.state) {
          return {
            playerX: json.state.player_x,
            playerY: json.state.player_y,
            activeQuestId: json.state.active_quest_id,
          };
        }
      }
    } catch {
      // Fallback to localStorage below
    }

    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(
          `${STORAGE_PREFIX}${this.worldId}`
        );
        if (raw) {
          return JSON.parse(raw) as SavedPlayerState;
        }
      } catch {
        return null;
      }
    }

    return null;
  }

  async save(state: SavedPlayerState): Promise<void> {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(
          `${STORAGE_PREFIX}${this.worldId}`,
          JSON.stringify(state)
        );
      } catch {
        // Ignore storage quota errors
      }
    }

    try {
      await fetch("/api/game-engine/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          worldId: this.worldId,
          playerX: Math.round(state.playerX),
          playerY: Math.round(state.playerY),
          activeQuestId: state.activeQuestId,
        }),
      });
    } catch {
      // Non-blocking network fallback
    }
  }
}
