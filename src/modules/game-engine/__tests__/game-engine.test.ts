import { beforeEach, describe, expect, it, vi } from "vitest";
import starterMeadow from "../../../../public/maps/starter-meadow.json";
import { assertGameWorldAccess } from "../auth";
import {
  computePlayerMovement,
  PLAYER_JUMP_VELOCITY,
  PLAYER_MOVE_SPEED,
} from "../entities/PlayerController";
import { GameEventBus } from "../managers/GameEventBus";
import { GameStateManager } from "../managers/GameStateManager";
import { tiledMapSchema, type TiledMapDefinition } from "../schemas";
import { DialogueSystem } from "../systems/DialogueSystem";
import {
  findNearestInteractable,
  InteractionSystem,
} from "../systems/InteractionSystem";
import { TilemapSystem } from "../systems/TilemapSystem";

describe("game-engine module", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("validates starter-meadow.json and extracts side-scrolling spawn, NPCs, and portals", () => {
    const parsed = tiledMapSchema.safeParse(starterMeadow);
    expect(parsed.success).toBe(true);

    const tilemap = new TilemapSystem(parsed.data as TiledMapDefinition);
    expect(tilemap.worldWidthPx).toBe(30 * 32);
    expect(tilemap.worldHeightPx).toBe(12 * 32);

    const entities = tilemap.extractEntities();
    expect(entities.npcs.length).toBeGreaterThanOrEqual(2);
    expect(entities.portals.length).toBe(1);
    expect(entities.spawn).toEqual({ x: 112, y: 272 });
  });

  it("computes player horizontal movement and grounded jump physics accurately", () => {
    expect(
      computePlayerMovement({ left: false, right: false, jump: false }, true)
    ).toEqual({
      velocityX: 0,
      velocityY: null,
      animation: "player-idle",
    });

    expect(
      computePlayerMovement({ left: false, right: true, jump: false }, true)
    ).toEqual({
      velocityX: PLAYER_MOVE_SPEED,
      velocityY: null,
      animation: "player-walk",
    });

    expect(
      computePlayerMovement({ left: true, right: false, jump: true }, true)
    ).toEqual({
      velocityX: -PLAYER_MOVE_SPEED,
      velocityY: PLAYER_JUMP_VELOCITY,
      animation: "player-jump",
    });

    // Cannot double-jump while airborne
    expect(
      computePlayerMovement({ left: false, right: false, jump: true }, false)
    ).toEqual({
      velocityX: 0,
      velocityY: null,
      animation: "player-jump",
    });
  });

  it("detects proximity interactions, handles dialogue/portal transitions, and prevents duplicate listeners", () => {
    const bus = new GameEventBus();
    const interactions = new InteractionSystem(bus);
    const onOpen = vi.fn();
    const dialogue = new DialogueSystem(bus, interactions, onOpen);

    expect(bus.listenerCount("interact:trigger")).toBe(1);

    const onPrompt = vi.fn();
    const onDialogue = vi.fn();
    const onExit = vi.fn();
    bus.on("prompt:change", onPrompt);
    bus.on("dialogue:open", onDialogue);
    bus.on("scene:exit", onExit);

    interactions.setAnchors([
      {
        x: 320,
        y: 256,
        target: {
          kind: "npc",
          npcId: "npc-1",
          npcName: "Guide",
          quest: null,
        },
      },
      {
        x: 864,
        y: 256,
        target: { kind: "portal", label: "Exit World" },
      },
    ]);

    // Out of range
    expect(
      findNearestInteractable(100, 256, [
        {
          x: 320,
          y: 256,
          target: { kind: "npc", npcId: "npc-1", npcName: "Guide", quest: null },
        },
      ])
    ).toBeNull();

    // Move near NPC
    interactions.update(310, 256);
    expect(onPrompt).toHaveBeenCalledTimes(1);
    bus.emit("interact:trigger");
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onDialogue).toHaveBeenCalledTimes(1);

    // Move near Portal
    interactions.update(860, 256);
    bus.emit("interact:trigger");
    expect(onExit).toHaveBeenCalledTimes(1);

    // Clean up prevents memory leaks / duplicate listeners
    dialogue.destroy();
    bus.clear();
    expect(bus.listenerCount("interact:trigger")).toBe(0);
  });

  it("saves and restores player world state", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Offline"));
    const manager = new GameStateManager("world-123", "student-123", {
      playerX: 96,
      playerY: 192,
      activeQuestId: null,
    });

    await manager.flush({
      playerX: 412,
      playerY: 192,
      activeQuestId: "quest-abc",
    });

    const restored = await manager.load();
    expect(restored).toEqual({
      playerX: 412,
      playerY: 192,
      activeQuestId: "quest-abc",
    });
  });

  it("allows authenticated roles and rejects null", () => {
    expect(() => assertGameWorldAccess("student")).not.toThrow();
    expect(() => assertGameWorldAccess(null)).toThrow();
  });
});
