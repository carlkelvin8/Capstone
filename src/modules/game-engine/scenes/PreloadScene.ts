import * as Phaser from "phaser";
import { bossForSubject } from "@/game/quest-run/boss-for-subject";
import type { BossCharacterDefinition } from "@/modules/bosses/registry";
import {
  getCharacterDefinition,
  type PlayableCharacterDefinition,
} from "@/modules/characters/registry";
import { loadAndValidateTiledMap } from "../loaders/TiledWorldLoader";
import type { GameEventBus } from "../managers/GameEventBus";
import { AnimationSystem } from "../systems/AnimationSystem";

export class PreloadScene extends Phaser.Scene {
  private isDestroyed = false;
  private readonly character: PlayableCharacterDefinition;
  private readonly boss: BossCharacterDefinition;

  constructor(
    private readonly mapPath: string,
    private readonly bus: GameEventBus,
    character?: PlayableCharacterDefinition,
    subjectName = "Mathematics"
  ) {
    super({ key: "PreloadScene" });
    this.character = character ?? getCharacterDefinition("swordsman");
    this.boss = bossForSubject(subjectName);
  }

  create(): void {
    this.isDestroyed = false;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.isDestroyed = true;
    });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.isDestroyed = true;
    });

    this.generateProceduralTextures();
    AnimationSystem.registerPlayerAnimations(this);

    const loadCharacterPoses = this.loadSelectedCharacterAssets();
    const loadMap = loadAndValidateTiledMap(this.mapPath);

    Promise.all([loadMap, loadCharacterPoses])
      .then(([mapData]) => {
        if (this.isDestroyed || !this.scene) return;
        this.applyPixelArtFiltering();
        this.registry.set("tiledMapData", mapData);
        this.scene.start("WorldScene");
      })
      .catch((err) => {
        if (this.isDestroyed) return;
        this.bus.emit("world:error", {
          message:
            err instanceof Error ? err.message : "Failed to load world assets.",
        });
      });
  }

  private loadSelectedCharacterAssets(): Promise<void> {
    // Load ONLY the selected student's character + assigned subject boss textures
    const posesToLoad = [
      "idle",
      "walk",
      "jump",
      "attack",
      "hurt",
      "victory",
    ] as const;
    let queued = 0;

    for (const pose of posesToLoad) {
      const key = `${this.character.slug}-${pose}`;
      if (!this.textures.exists(key)) {
        this.load.image(key, this.character.poses[pose]);
        queued += 1;
      }
    }

    const charFxKey = `effect-char-${this.character.slug}`;
    if (!this.textures.exists(charFxKey)) {
      this.load.image(charFxKey, this.character.attackStyle.effectTexturePath);
      queued += 1;
    }

    for (const pose of ["idle", "attack", "hurt", "defeat"] as const) {
      const key = `${this.boss.slug}-${pose}`;
      if (!this.textures.exists(key)) {
        this.load.image(key, this.boss.poses[pose]);
        queued += 1;
      }
    }

    if (queued === 0) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      this.load.once(Phaser.Loader.Events.COMPLETE, () => resolve());
      this.load.start();
    });
  }

  private applyPixelArtFiltering(): void {
    for (const pose of [
      "idle",
      "walk",
      "jump",
      "attack",
      "hurt",
      "victory",
    ] as const) {
      const tex = this.textures.get(`${this.character.slug}-${pose}`);
      if (tex && typeof tex.setFilter === "function") {
        tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }
    for (const pose of ["idle", "attack", "hurt", "defeat"] as const) {
      const tex = this.textures.get(`${this.boss.slug}-${pose}`);
      if (tex && typeof tex.setFilter === "function") {
        tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }
  }

  private generateProceduralTextures(): void {
    // Ground tile (32x32)
    if (!this.textures.exists("tile-ground")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x475569, 1);
      g.fillRect(0, 0, 32, 32);
      g.fillStyle(0x16a34a, 1);
      g.fillRect(0, 0, 32, 8);
      g.generateTexture("tile-ground", 32, 32);
      g.destroy();
    }

    // Stone platform tile (32x32)
    if (!this.textures.exists("tile-stone")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x64748b, 1);
      g.fillRect(0, 0, 32, 32);
      g.lineStyle(2, 0x334155, 1);
      g.strokeRect(1, 1, 30, 30);
      g.generateTexture("tile-stone", 32, 32);
      g.destroy();
    }

    // Portal texture (32x32)
    if (!this.textures.exists("portal-tile")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x0ea5e9, 0.9);
      g.fillRoundedRect(4, 2, 24, 28, 6);
      g.lineStyle(2, 0x0369a1, 1);
      g.strokeRoundedRect(4, 2, 24, 28, 6);
      g.generateTexture("portal-tile", 32, 32);
      g.destroy();
    }

    // Playable character sprite sheet (4 frames of 32x32: idle, walk1, walk2, jump)
    if (!this.textures.exists("player-sheet")) {
      const canvasTex = this.textures.createCanvas("player-sheet", 128, 32);
      const ctx = canvasTex?.getContext();
      if (ctx && canvasTex) {
        const colors = ["#1d4ed8", "#2563eb", "#1e40af", "#3b82f6"];
        for (let frame = 0; frame < 4; frame++) {
          const ox = frame * 32;
          // Body
          ctx.fillStyle = colors[frame] ?? "#1d4ed8";
          ctx.fillRect(ox + 8, 8, 16, 18);
          // Head
          ctx.fillStyle = "#fde68a";
          ctx.fillRect(ox + 10, 2, 12, 8);
          // Legs (animated offset)
          ctx.fillStyle = "#0f172a";
          const legOffset = frame === 1 ? -2 : frame === 2 ? 2 : 0;
          ctx.fillRect(ox + 9, 26 + legOffset, 5, 6);
          ctx.fillRect(ox + 18, 26 - legOffset, 5, 6);
        }
        canvasTex.refresh();
        canvasTex.add(0, 0, 0, 0, 32, 32);
        canvasTex.add(1, 0, 32, 0, 32, 32);
        canvasTex.add(2, 0, 64, 0, 32, 32);
        canvasTex.add(3, 0, 96, 0, 32, 32);
      }
    }

    // NPC sprite sheet (32x32)
    if (!this.textures.exists("npc-sheet")) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xd97706, 1);
      g.fillRect(8, 8, 16, 22);
      g.fillStyle(0xfef3c7, 1);
      g.fillRect(10, 2, 12, 8);
      g.generateTexture("npc-sheet", 32, 32);
      g.destroy();
    }
  }
}
