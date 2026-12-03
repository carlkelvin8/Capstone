import type { RunState } from "@/game/quest-run/engine";
import type { TouchInputState, WorldQuestPayload } from "../types";

export type InteractionTarget =
  | {
      kind: "npc";
      npcId: string;
      npcName: string;
      quest: WorldQuestPayload | null;
    }
  | {
      kind: "portal";
      label: string;
    };

export interface GameEventMap {
  "world:ready": { worldId: string };
  "world:error": { message: string };
  "prompt:change": InteractionTarget | null;
  "interact:trigger": void;
  "dialogue:open": InteractionTarget;
  "pause:toggle": boolean;
  "scene:reset": void;
  "scene:exit": void;
  "touch:input": TouchInputState;
  "player:moved": { x: number; y: number };
  "world:boss-state": RunState;
  "world:answer-question": number;
  "world:trigger-special": void;
}

type Listener<T> = (payload: T) => void;

export class GameEventBus {
  private listeners = new Map<keyof GameEventMap, Set<Listener<never>>>();

  on<K extends keyof GameEventMap>(
    event: K,
    listener: Listener<GameEventMap[K]>
  ): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener<never>);
    return () => this.off(event, listener);
  }

  off<K extends keyof GameEventMap>(
    event: K,
    listener: Listener<GameEventMap[K]>
  ): void {
    this.listeners.get(event)?.delete(listener as Listener<never>);
  }

  emit<K extends keyof GameEventMap>(
    event: K,
    ...args: GameEventMap[K] extends void ? [] : [GameEventMap[K]]
  ): void {
    const set = this.listeners.get(event);
    if (!set) return;
    const payload = args[0] as GameEventMap[K];
    for (const fn of Array.from(set)) {
      (fn as Listener<GameEventMap[K]>)(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }

  listenerCount(event: keyof GameEventMap): number {
    return this.listeners.get(event)?.size ?? 0;
  }
}
