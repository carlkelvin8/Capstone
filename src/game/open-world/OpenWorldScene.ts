import * as Phaser from "phaser";
import type { PlayableCharacterDefinition } from "@/modules/characters/registry";
import type { OpenWorldEngine } from "./engine";
import {
  DIRECTION_META,
  SPAWN_X,
  SPAWN_Y,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from "./world-data";

export interface OpenWorldSceneConfig {
  engine: OpenWorldEngine;
  character: PlayableCharacterDefinition;
  onReady?: () => void;
}

const VIEW_WIDTH = 960;
const VIEW_HEIGHT = 540;
const HERO_SPEED = 245;
const INTERACT_RADIUS = 82;

type InteractTarget =
  | { kind: "tree" | "rock"; id: string; label: string; dist: number; x: number; y: number }
  | { kind: "shrine"; id: string; label: string; dist: number; x: number; y: number }
  | { kind: "monster"; id: string; label: string; dist: number; x: number; y: number };

export class OpenWorldScene extends Phaser.Scene {
  private readonly cfg: OpenWorldSceneConfig;
  private hero!: Phaser.GameObjects.Sprite;
  private heroShadow!: Phaser.GameObjects.Ellipse;
  private compassArrow!: Phaser.GameObjects.Triangle;
  private compassLabel!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;

  private resourceSprites = new Map<string, Phaser.GameObjects.Image>();
  private shrineSprites = new Map<string, Phaser.GameObjects.Image>();
  private monsterSprites = new Map<string, Phaser.GameObjects.Sprite>();

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
  };
  private interactKey!: Phaser.Input.Keyboard.Key;
  private spaceKey!: Phaser.Input.Keyboard.Key;

  private virtualDx = 0;
  private virtualDy = 0;
  private nearestTarget: InteractTarget | null = null;
  private unsubscribe: (() => void) | null = null;

  constructor(config: OpenWorldSceneConfig) {
    super({ key: "OpenWorldScene" });
    this.cfg = config;
  }

  public setVirtualMove(dx: number, dy: number): void {
    this.virtualDx = dx;
    this.virtualDy = dy;
  }

  public triggerInteract(): void {
    const state = this.cfg.engine.getState();
    if (state.encounter || !this.nearestTarget) return;

    const target = this.nearestTarget;
    if (target.kind === "tree" || target.kind === "rock") {
      const result = this.cfg.engine.interactResource(target.id);
      if (result.harvested) {
        this.animateHarvest(target.id, target.kind);
      }
      return;
    }
    if (target.kind === "shrine") {
      this.cfg.engine.openShrine(target.id);
      return;
    }
    if (target.kind === "monster") {
      this.cfg.engine.openMonster(target.id);
    }
  }

  preload(): void {
    const { character } = this.cfg;
    for (const pose of ["idle", "attack", "victory"] as const) {
      const key = `ow-hero-${character.slug}-${pose}`;
      if (!this.textures.exists(key)) {
        this.load.image(key, character.poses[pose]);
      }
    }
    for (const monster of this.cfg.engine.getMonsters()) {
      const idleKey = `ow-boss-${monster.boss.slug}-idle`;
      if (!this.textures.exists(idleKey)) {
        this.load.image(idleKey, monster.boss.poses.idle);
      }
    }
  }

  create(): void {
    this.createWorldTextures();
    this.buildTerrain();

    // Create Trees & Rocks
    for (const node of this.cfg.engine.getResources()) {
      const texKey =
        node.kind === "tree"
          ? node.hasQuestion
            ? "ow-tree-ancient"
            : "ow-tree"
          : node.hasQuestion
          ? "ow-rock-rune"
          : "ow-rock";
      const sprite = this.add
        .image(node.x, node.y, texKey)
        .setDepth(node.y)
        .setInteractive({ useHandCursor: true });
      sprite.on("pointerdown", () => {
        if (this.nearestTarget?.id === node.id) {
          this.triggerInteract();
        }
      });
      this.resourceSprites.set(node.id, sprite);
    }

    // Create Question Shrines
    for (const shrine of this.cfg.engine.getShrines()) {
      const sprite = this.add
        .image(shrine.x, shrine.y, "ow-shrine")
        .setDepth(shrine.y)
        .setInteractive({ useHandCursor: true });
      sprite.on("pointerdown", () => {
        if (this.nearestTarget?.id === shrine.id) {
          this.triggerInteract();
        }
      });
      this.shrineSprites.set(shrine.id, sprite);
    }

    // Create Directional Monsters
    for (const monster of this.cfg.engine.getMonsters()) {
      const sprite = this.add
        .sprite(monster.x, monster.y, `ow-boss-${monster.boss.slug}-idle`)
        .setDisplaySize(96, 96)
        .setDepth(monster.y)
        .setInteractive({ useHandCursor: true });

      this.tweens.add({
        targets: sprite,
        y: monster.y - 6,
        duration: 1400,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });

      this.add
        .text(monster.x, monster.y - 60, `${monster.boss.name}`, {
          fontFamily: "monospace",
          fontSize: "12px",
          fontStyle: "bold",
          color: "#fecaca",
          backgroundColor: "#0f172acc",
          padding: { x: 6, y: 3 },
        })
        .setOrigin(0.5)
        .setDepth(monster.y + 10);

      sprite.on("pointerdown", () => {
        if (this.nearestTarget?.id === monster.id) {
          this.triggerInteract();
        }
      });
      this.monsterSprites.set(monster.id, sprite);
    }

    // Hero
    this.heroShadow = this.add
      .ellipse(SPAWN_X, SPAWN_Y + 24, 38, 14, 0x020617, 0.45)
      .setDepth(SPAWN_Y - 1);
    this.hero = this.add
      .sprite(SPAWN_X, SPAWN_Y, `ow-hero-${this.cfg.character.slug}-idle`)
      .setDisplaySize(64, 64)
      .setDepth(SPAWN_Y);

    // Orbiting directional compass arrow pointing to nearest monster
    this.compassArrow = this.add
      .triangle(SPAWN_X, SPAWN_Y, 0, -10, 18, 0, 0, 10, 0xfbbf24, 0.95)
      .setStrokeStyle(2, 0x78350f)
      .setDepth(WORLD_HEIGHT + 50);

    this.compassLabel = this.add
      .text(SPAWN_X, SPAWN_Y, "", {
        fontFamily: "monospace",
        fontSize: "11px",
        fontStyle: "bold",
        color: "#fde68a",
        backgroundColor: "#09111ecc",
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(WORLD_HEIGHT + 51);

    // Floating proximity prompt
    this.promptText = this.add
      .text(SPAWN_X, SPAWN_Y - 48, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        fontStyle: "bold",
        color: "#f8fafc",
        backgroundColor: "#0f172ae6",
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(WORLD_HEIGHT + 60)
      .setVisible(false);

    // Camera setup
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.cameras.main.startFollow(this.hero, true, 0.12, 0.12);
    this.cameras.main.setZoom(1);

    // Keyboard controls
    if (this.input.keyboard) {
      this.cursors = this.input.keyboard.createCursorKeys();
      this.wasd = {
        up: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        down: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
        left: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        right: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      };
      this.interactKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);
      this.spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    }

    this.unsubscribe = this.cfg.engine.subscribe(() => {
      this.syncVisualStates();
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubscribe?.();
    });

    this.cfg.onReady?.();
  }

  private syncVisualStates(): void {
    const snap = this.cfg.engine.getState();

    // Sync hero position if reset/respawned
    if (Math.hypot(this.hero.x - snap.heroX, this.hero.y - snap.heroY) > 64) {
      this.hero.setPosition(snap.heroX, snap.heroY);
    }

    for (const res of this.cfg.engine.getResources()) {
      const sprite = this.resourceSprites.get(res.id);
      if (sprite && !res.harvested && !sprite.visible) {
        sprite.setVisible(true).setAlpha(1).setScale(1);
      }
    }

    for (const shrine of this.cfg.engine.getShrines()) {
      const sprite = this.shrineSprites.get(shrine.id);
      if (sprite) {
        sprite.setTexture(shrine.cleared ? "ow-shrine-cleared" : "ow-shrine");
      }
    }

    for (const monster of this.cfg.engine.getMonsters()) {
      const sprite = this.monsterSprites.get(monster.id);
      if (sprite) {
        sprite.setAlpha(monster.defeated ? 0.22 : 1);
      }
    }
  }

  private animateHarvest(id: string, kind: "tree" | "rock"): void {
    const sprite = this.resourceSprites.get(id);
    if (!sprite) return;

    this.tweens.add({
      targets: sprite,
      y: kind === "tree" ? sprite.y - 28 : sprite.y - 10,
      scaleX: kind === "tree" ? 0.85 : 1.15,
      scaleY: kind === "tree" ? 1.15 : 0.7,
      alpha: 0,
      duration: 360,
      ease: "Back.easeIn",
      onComplete: () => {
        sprite.setVisible(false);
      },
    });
  }

  private buildTerrain(): void {
    const g = this.add.graphics().setDepth(0);

    // Base lush overworld grass
    g.fillStyle(0x1b3a2f, 1);
    g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Biome regions
    // North: Whispering Pines (deep emerald)
    g.fillStyle(0x173f33, 0.85);
    g.fillRect(450, 0, 1500, 620);

    // East: Numberland Quarry (warm slate/ochre)
    g.fillStyle(0x2c3643, 0.85);
    g.fillRect(1500, 450, 900, 900);

    // South: Lexicon Ruins (mossy stone)
    g.fillStyle(0x28352e, 0.85);
    g.fillRect(450, 1180, 1500, 620);

    // West: Astral Overlook (twilight indigo)
    g.fillStyle(0x212946, 0.85);
    g.fillRect(0, 450, 900, 900);

    // Cardinal Cobblestone Roads radiating from Sanctuary Camp
    g.fillStyle(0x475569, 0.55);
    g.fillRect(SPAWN_X - 44, 170, 88, WORLD_HEIGHT - 340); // N-S road
    g.fillRect(190, SPAWN_Y - 44, WORLD_WIDTH - 380, 88); // E-W road

    // Central Sanctuary Camp Plaza
    g.fillStyle(0x334155, 0.9);
    g.fillCircle(SPAWN_X, SPAWN_Y, 130);
    g.lineStyle(3, 0xd3bd86, 0.45);
    g.strokeCircle(SPAWN_X, SPAWN_Y, 130);

    // Campfire glow
    g.fillStyle(0xf59e0b, 0.3);
    g.fillCircle(SPAWN_X, SPAWN_Y - 40, 26);
    g.fillStyle(0xfbbf24, 0.9);
    g.fillCircle(SPAWN_X, SPAWN_Y - 40, 10);

    // Biome Signposts
    const signs: Array<[number, number, string, string]> = [
      [SPAWN_X, SPAWN_Y - 95, "↑ NORTH: Whispering Pines (Science)", DIRECTION_META.north.color],
      [SPAWN_X + 195, SPAWN_Y, "→ EAST: Numberland Quarry (Math)", DIRECTION_META.east.color],
      [SPAWN_X, SPAWN_Y + 95, "↓ SOUTH: Lexicon Ruins (English)", DIRECTION_META.south.color],
      [SPAWN_X - 195, SPAWN_Y, "← WEST: Astral Overlook (Mixed)", DIRECTION_META.west.color],
    ];
    for (const [x, y, text, color] of signs) {
      this.add
        .text(x, y, text, {
          fontFamily: "monospace",
          fontSize: "12px",
          fontStyle: "bold",
          color,
          backgroundColor: "#09111ed9",
          padding: { x: 8, y: 4 },
        })
        .setOrigin(0.5)
        .setDepth(5);
    }
  }

  private createWorldTextures(): void {
    const make = (key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void) => {
      if (this.textures.exists(key)) return;
      const g = this.make.graphics({ x: 0, y: 0 });
      draw(g);
      g.generateTexture(key, w, h);
      g.destroy();
    };

    // Wild Pine Tree
    make("ow-tree", 56, 72, (g) => {
      g.fillStyle(0x020617, 0.35);
      g.fillEllipse(28, 64, 38, 12);
      g.fillStyle(0x78350f, 1);
      g.fillRect(22, 42, 12, 22);
      g.fillStyle(0x15803d, 1);
      g.fillTriangle(28, 4, 6, 44, 50, 44);
      g.fillStyle(0x22c55e, 0.9);
      g.fillTriangle(28, 10, 12, 34, 44, 34);
    });

    // Ancient Spirit Tree (with golden aura)
    make("ow-tree-ancient", 56, 72, (g) => {
      g.fillStyle(0xfbbf24, 0.22);
      g.fillCircle(28, 34, 26);
      g.fillStyle(0x78350f, 1);
      g.fillRect(22, 42, 12, 22);
      g.fillStyle(0x047857, 1);
      g.fillTriangle(28, 4, 6, 44, 50, 44);
      g.fillStyle(0xfde047, 0.9);
      g.fillCircle(28, 26, 5);
    });

    // Mossy Rock
    make("ow-rock", 48, 40, (g) => {
      g.fillStyle(0x020617, 0.35);
      g.fillEllipse(24, 34, 40, 10);
      g.fillStyle(0x64748b, 1);
      g.fillRoundedRect(6, 10, 36, 24, 8);
      g.fillStyle(0x94a3b8, 1);
      g.fillRoundedRect(10, 12, 20, 10, 5);
      g.fillStyle(0x22c55e, 0.7);
      g.fillCircle(32, 20, 5);
    });

    // Runic Boulder
    make("ow-rock-rune", 48, 40, (g) => {
      g.fillStyle(0x38bdf8, 0.22);
      g.fillCircle(24, 22, 22);
      g.fillStyle(0x475569, 1);
      g.fillRoundedRect(6, 10, 36, 24, 8);
      g.fillStyle(0x38bdf8, 0.95);
      g.fillRect(21, 14, 6, 14);
      g.fillRect(17, 18, 14, 4);
    });

    // Question Shrine [?]
    make("ow-shrine", 48, 58, (g) => {
      g.fillStyle(0x38bdf8, 0.25);
      g.fillCircle(24, 26, 22);
      g.fillStyle(0x1e293b, 1);
      g.fillRoundedRect(10, 10, 28, 42, 6);
      g.lineStyle(2, 0x38bdf8, 1);
      g.strokeRoundedRect(10, 10, 28, 42, 6);
      g.fillStyle(0x7dd3fc, 1);
      g.fillCircle(24, 26, 8);
    });

    make("ow-shrine-cleared", 48, 58, (g) => {
      g.fillStyle(0xfbbf24, 0.25);
      g.fillCircle(24, 26, 22);
      g.fillStyle(0x1e293b, 1);
      g.fillRoundedRect(10, 10, 28, 42, 6);
      g.lineStyle(2, 0xfbbf24, 1);
      g.strokeRoundedRect(10, 10, 28, 42, 6);
      g.fillStyle(0xfde047, 1);
      g.fillCircle(24, 26, 8);
    });
  }

  update(_time: number, delta: number): void {
    const snap = this.cfg.engine.getState();

    // Pause movement while answering a question
    if (!snap.encounter) {
      let dx = this.virtualDx;
      let dy = this.virtualDy;

      if (this.cursors) {
        if (this.cursors.left.isDown || this.wasd?.left.isDown) dx -= 1;
        if (this.cursors.right.isDown || this.wasd?.right.isDown) dx += 1;
        if (this.cursors.up.isDown || this.wasd?.up.isDown) dy -= 1;
        if (this.cursors.down.isDown || this.wasd?.down.isDown) dy += 1;
      }

      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy);
        const dt = delta / 1000;
        const nextX = Phaser.Math.Clamp(
          this.hero.x + (dx / len) * HERO_SPEED * dt,
          40,
          WORLD_WIDTH - 40
        );
        const nextY = Phaser.Math.Clamp(
          this.hero.y + (dy / len) * HERO_SPEED * dt,
          40,
          WORLD_HEIGHT - 40
        );
        this.hero.setPosition(nextX, nextY);
        if (dx < 0) this.hero.setFlipX(true);
        if (dx > 0) this.hero.setFlipX(false);
      }

      if (
        (this.interactKey && Phaser.Input.Keyboard.JustDown(this.interactKey)) ||
        (this.spaceKey && Phaser.Input.Keyboard.JustDown(this.spaceKey))
      ) {
        this.triggerInteract();
      }
    }

    this.heroShadow.setPosition(this.hero.x, this.hero.y + 24).setDepth(this.hero.y - 1);
    this.hero.setDepth(this.hero.y);

    // Find nearest interactable
    this.nearestTarget = this.findNearestTarget(this.hero.x, this.hero.y);
    if (this.nearestTarget && !snap.encounter) {
      this.promptText
        .setText(`[E / Space] ${this.nearestTarget.label}`)
        .setPosition(this.nearestTarget.x, this.nearestTarget.y - 48)
        .setVisible(true);
    } else {
      this.promptText.setVisible(false);
    }

    this.cfg.engine.updateHeroPosition(
      this.hero.x,
      this.hero.y,
      this.nearestTarget ? this.nearestTarget.label : null
    );

    // Update orbiting monster compass arrow
    const nearestMonster = this.cfg.engine.getState().nearestMonster;
    if (nearestMonster) {
      const orbitDist = 56;
      const ax = this.hero.x + Math.cos(nearestMonster.angleRad) * orbitDist;
      const ay = this.hero.y + Math.sin(nearestMonster.angleRad) * orbitDist;
      this.compassArrow
        .setVisible(true)
        .setPosition(ax, ay)
        .setRotation(nearestMonster.angleRad);
      this.compassLabel
        .setVisible(true)
        .setText(`${nearestMonster.arrow} ${nearestMonster.distanceMeters}m`)
        .setPosition(ax, ay + 18);
    } else {
      this.compassArrow.setVisible(false);
      this.compassLabel.setVisible(false);
    }
  }

  private findNearestTarget(hx: number, hy: number): InteractTarget | null {
    let best: InteractTarget | null = null;

    for (const res of this.cfg.engine.getResources()) {
      if (res.harvested) continue;
      const dist = Math.hypot(res.x - hx, res.y - hy);
      if (dist <= INTERACT_RADIUS && (!best || dist < best.dist)) {
        best = {
          kind: res.kind,
          id: res.id,
          label: res.kind === "tree" ? `Pull ${res.label}` : `Break ${res.label}`,
          dist,
          x: res.x,
          y: res.y,
        };
      }
    }

    for (const shrine of this.cfg.engine.getShrines()) {
      if (shrine.cleared) continue;
      const dist = Math.hypot(shrine.x - hx, shrine.y - hy);
      if (dist <= INTERACT_RADIUS && (!best || dist < best.dist)) {
        best = {
          kind: "shrine",
          id: shrine.id,
          label: `Answer ${shrine.label}`,
          dist,
          x: shrine.x,
          y: shrine.y,
        };
      }
    }

    for (const monster of this.cfg.engine.getMonsters()) {
      if (monster.defeated) continue;
      const dist = Math.hypot(monster.x - hx, monster.y - hy);
      if (dist <= INTERACT_RADIUS + 20 && (!best || dist < best.dist)) {
        best = {
          kind: "monster",
          id: monster.id,
          label: `Fight ${monster.boss.name}`,
          dist,
          x: monster.x,
          y: monster.y,
        };
      }
    }

    return best;
  }
}

export { VIEW_WIDTH, VIEW_HEIGHT };
