import * as Phaser from "phaser";
import { NpcController } from "../entities/NpcController";
import { PlayerController } from "../entities/PlayerController";
import type { GameEventBus } from "../managers/GameEventBus";
import { GameStateManager } from "../managers/GameStateManager";
import type { TiledMapDefinition } from "../schemas";
import { CameraSystem } from "../systems/CameraSystem";
import { CollisionSystem } from "../systems/CollisionSystem";
import { DialogueSystem } from "../systems/DialogueSystem";
import {
  InteractionSystem,
  type InteractiveAnchor,
} from "../systems/InteractionSystem";
import { TilemapSystem } from "../systems/TilemapSystem";
import type { AuthorizedGameWorldPayload } from "../types";

export class WorldScene extends Phaser.Scene {
  private playerController?: PlayerController;
  private npcController?: NpcController;
  private collisionSystem?: CollisionSystem;
  private interactionSystem?: InteractionSystem;
  private dialogueSystem?: DialogueSystem;
  private stateManager?: GameStateManager;
  private unsubscribers: Array<() => void> = [];
  private isPaused = false;
  private lastSaveAt = 0;

  constructor(
    private readonly payload: AuthorizedGameWorldPayload,
    private readonly bus: GameEventBus
  ) {
    super({ key: "WorldScene" });
  }

  create(): void {
    const mapData = this.registry.get("tiledMapData") as
      | TiledMapDefinition
      | undefined;
    if (!mapData) {
      this.bus.emit("world:error", { message: "Tiled map data missing." });
      return;
    }

    const tilemapSystem = new TilemapSystem(mapData);
    const platforms = tilemapSystem.buildPlatforms(this);
    const entities = tilemapSystem.extractEntities();

    this.physics.world.setBounds(
      0,
      0,
      tilemapSystem.worldWidthPx,
      tilemapSystem.worldHeightPx
    );

    this.stateManager = new GameStateManager(this.payload.worldId);

    this.interactionSystem = new InteractionSystem(this.bus);
    this.dialogueSystem = new DialogueSystem(
      this.bus,
      this.interactionSystem,
      () => this.setPaused(true)
    );

    this.playerController = new PlayerController(
      this,
      entities.spawn.x,
      entities.spawn.y,
      () => this.bus.emit("interact:trigger"),
      this.payload.selectedCharacter
    );

    this.npcController = new NpcController();
    const spawnedNpcs = this.npcController.spawnFromMap(
      this,
      entities.npcs,
      this.payload.quests
    );

    const anchors: InteractiveAnchor[] = spawnedNpcs.map((npc) => ({
      x: npc.sprite.x,
      y: npc.sprite.y,
      target: {
        kind: "npc",
        npcId: npc.id,
        npcName: npc.name,
        quest: npc.quest,
      },
    }));

    for (const portal of entities.portals) {
      this.add.image(portal.x, portal.y, "portal-tile");
      anchors.push({
        x: portal.x,
        y: portal.y,
        target: { kind: "portal", label: "Exit World" },
      });
    }

    this.interactionSystem.setAnchors(anchors);

    this.collisionSystem = new CollisionSystem();
    this.collisionSystem.registerPlatformCollisions(
      this,
      [this.playerController.sprite],
      platforms
    );

    new CameraSystem().configureFollow(
      this,
      this.playerController.sprite,
      tilemapSystem.worldWidthPx,
      tilemapSystem.worldHeightPx
    );

    this.unsubscribers.push(
      this.bus.on("pause:toggle", (paused) => this.setPaused(paused)),
      this.bus.on("touch:input", (touch) =>
        this.playerController?.setTouchInput(touch)
      )
    );

    if (this.input.keyboard) {
      const escKey = this.input.keyboard.addKey("ESC");
      const onEsc = () => this.bus.emit("pause:toggle", !this.isPaused);
      escKey.on("down", onEsc);
      this.unsubscribers.push(() => escKey.off("down", onEsc));
    }

    // Restore saved position if available
    void this.stateManager.load().then((saved) => {
      if (saved && this.playerController && this.scene.isActive("WorldScene")) {
        this.playerController.sprite.setPosition(saved.playerX, saved.playerY);
      }
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanup());

    this.bus.emit("world:ready", { worldId: this.payload.worldId });
  }

  update(time: number): void {
    if (this.isPaused || !this.playerController || !this.interactionSystem) {
      return;
    }

    this.playerController.update();
    const { x, y } = this.playerController.sprite;
    this.interactionSystem.update(x, y);

    if (time - this.lastSaveAt > 4000) {
      this.lastSaveAt = time;
      void this.stateManager?.save({
        playerX: x,
        playerY: y,
        activeQuestId: this.payload.quests[0]?.id ?? null,
      });
    }
  }

  private setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (paused) {
      this.physics.pause();
      if (this.playerController) {
        void this.stateManager?.save({
          playerX: this.playerController.sprite.x,
          playerY: this.playerController.sprite.y,
          activeQuestId: this.payload.quests[0]?.id ?? null,
        });
      }
    } else {
      this.physics.resume();
    }
  }

  private cleanup(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
    this.playerController?.destroy();
    this.npcController?.destroy();
    this.collisionSystem?.destroy();
    this.dialogueSystem?.destroy();
  }
}
