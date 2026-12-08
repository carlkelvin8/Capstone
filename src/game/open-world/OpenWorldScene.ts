import * as Phaser from "phaser";
import type { PlayableCharacterDefinition } from "@/modules/characters/registry";
import type { OpenWorldEngine } from "./engine";
import {
  DIRECTION_META,
  QUARRY_BRIDGE,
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
const HERO_SPEED = 260;
const INTERACT_RADIUS = 88;

type InteractTarget =
  | { kind: "tree" | "rock"; id: string; label: string; dist: number; x: number; y: number }
  | { kind: "shrine"; id: string; label: string; dist: number; x: number; y: number }
  | { kind: "goblin"; id: string; label: string; dist: number; x: number; y: number }
  | { kind: "monster"; id: string; label: string; dist: number; x: number; y: number };

interface GoblinVisual {
  sprite: Phaser.GameObjects.Image;
  ring: Phaser.GameObjects.Image;
  badge: Phaser.GameObjects.Text;
}

interface MonsterVisual {
  sprite: Phaser.GameObjects.Sprite;
  aura: Phaser.GameObjects.Image;
  ring: Phaser.GameObjects.Image;
  hpBg: Phaser.GameObjects.Rectangle;
  hpFill: Phaser.GameObjects.Rectangle;
  hpText: Phaser.GameObjects.Text;
}

interface ShrineVisual {
  sprite: Phaser.GameObjects.Image;
  beam: Phaser.GameObjects.Rectangle;
  ring: Phaser.GameObjects.Image;
}

export class OpenWorldScene extends Phaser.Scene {
  private readonly cfg: OpenWorldSceneConfig;
  private hero!: Phaser.GameObjects.Sprite;
  private heroShadow!: Phaser.GameObjects.Ellipse;
  private heroAura!: Phaser.GameObjects.Image;
  private compassArrow!: Phaser.GameObjects.Triangle;
  private compassGlow!: Phaser.GameObjects.Image;
  private compassLabel!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;

  private resourceSprites = new Map<string, Phaser.GameObjects.Image>();
  private resourceAuras = new Map<string, Phaser.GameObjects.Image>();
  private shrineVisuals = new Map<string, ShrineVisual>();
  private goblinVisuals = new Map<string, GoblinVisual>();
  private monsterVisuals = new Map<string, MonsterVisual>();

  private quarryApproach!: Phaser.GameObjects.Arc;
  private quarryBridgeSign!: Phaser.GameObjects.Text;
  private quarryBeacon!: Phaser.GameObjects.Arc;
  private reducedMotion = false;
  private modalOpen = false;
  private readonly quarryStones: Phaser.GameObjects.Rectangle[] = [];
  private readonly pineLanterns: Phaser.GameObjects.Arc[] = [];

  private rotatingRings: Phaser.GameObjects.Image[] = [];
  private fireGlows: Phaser.GameObjects.Image[] = [];

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
  };
  private interactKey!: Phaser.Input.Keyboard.Key;
  private jumpRemaining = 0;
  private spaceKey!: Phaser.Input.Keyboard.Key;

  private virtualDx = 0;
  private virtualDy = 0;
  private lastHudSyncAt = 0;
  private lastHudX = -9999;
  private lastHudY = -9999;
  private lastHudPrompt: string | null = null;
  private nearestTarget: InteractTarget | null = null;
  private unsubscribe: (() => void) | null = null;
  private lastFxSeq = 0;
  private dustCooldown = 0;
  private walkBobPhase = 0;
  private isWalking = false;

  constructor(config: OpenWorldSceneConfig) {
    super({ key: "OpenWorldScene" });
    this.cfg = config;
  }

  public setVirtualMove(dx: number, dy: number): void {
    this.virtualDx = dx;
    this.virtualDy = dy;
  }

  public setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (!open) this.syncQuarryProgress(this.cfg.engine.getState());
    this.setVirtualMove(0, 0);
    if (this.input.keyboard) {
      this.input.keyboard.resetKeys();
      this.input.keyboard.enabled = !open;
    }
  }

  public triggerJump(): void {
    if (!this.hero || this.jumpRemaining > 0 || this.modalOpen || this.cfg.engine.getState().encounter) return;
    this.jumpRemaining = 420;
  }

  public triggerInteract(): void {
    const state = this.cfg.engine.getState();
    if (state.encounter || !this.nearestTarget) return;

    const target = this.nearestTarget;
    if (target.kind === "tree" || target.kind === "rock") {
      const result = this.cfg.engine.interactResource(target.id);
      if (result.harvested) {
        this.animateHarvest(target.id, target.kind, target.x, target.y);
      }
      return;
    }
    if (target.kind === "shrine") {
      this.cfg.engine.openShrine(target.id);
      return;
    }
    if (target.kind === "goblin") {
      this.cfg.engine.openGoblin(target.id);
      return;
    }
    if (target.kind === "monster") {
      this.cfg.engine.openMonster(target.id);
    }
  }

  preload(): void {
    const { character } = this.cfg;
    for (const pose of ["idle", "walk", "attack", "victory"] as const) {
      const key = `ow-hero-${character.slug}-${pose}`;
      if (!this.textures.exists(key)) {
        this.load.image(key, character.poses[pose]);
      }
    }
    const charFx = `ow-fx-${character.slug}`;
    if (!this.textures.exists(charFx)) {
      this.load.image(charFx, character.attackStyle.effectTexturePath);
    }
    for (const monster of this.cfg.engine.getMonsters()) {
      const idleKey = `ow-boss-${monster.boss.slug}-idle`;
      if (!this.textures.exists(idleKey)) {
        this.load.image(idleKey, monster.boss.poses.idle);
      }
      const defeatKey = `ow-boss-${monster.boss.slug}-defeat`;
      if (!this.textures.exists(defeatKey)) {
        this.load.image(defeatKey, monster.boss.poses.defeat);
      }
    }
  }

  create(): void {
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.createWorldTextures();
    this.buildTerrain();
    this.buildAmbientParticles();
    this.buildInteractables();
    this.buildHero();
    this.buildAtmosphereOverlay();

    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.cameras.main.startFollow(this.hero, true, 0.11, 0.11);
    this.cameras.main.setZoom(1.06);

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

    const cleanup = () => {
      this.unsubscribe?.();
      this.unsubscribe = null;
      this.resourceSprites.clear();
      this.resourceAuras.clear();
      this.shrineVisuals.clear();
      this.goblinVisuals.clear();
      this.monsterVisuals.clear();
      this.quarryStones.length = 0;
      this.pineLanterns.length = 0;
      this.rotatingRings = [];
      this.fireGlows = [];
    };

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);

    this.syncVisualStates();
    this.cfg.onReady?.();
  }

  private buildHero(): void {
    const accentColor = parseInt(
      this.cfg.character.attackStyle.effectColorHex.replace("#", ""),
      16
    );

    this.heroAura = this.add
      .image(SPAWN_X, SPAWN_Y + 20, "ow-glow")
      .setTint(Number.isNaN(accentColor) ? 0x38bdf8 : accentColor)
      .setScale(0.75, 0.42)
      .setAlpha(0.45)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(SPAWN_Y - 2);

    this.heroShadow = this.add
      .ellipse(SPAWN_X, SPAWN_Y + 25, 42, 15, 0x020617, 0.55)
      .setDepth(SPAWN_Y - 1);

    this.hero = this.add
      .sprite(SPAWN_X, SPAWN_Y, `ow-hero-${this.cfg.character.slug}-idle`)
      .setDisplaySize(68, 68)
      .setDepth(SPAWN_Y);

    // Glowing monster compass arrow orbiting hero
    this.compassGlow = this.add
      .image(SPAWN_X, SPAWN_Y, "ow-glow")
      .setTint(0xfbbf24)
      .setScale(0.45)
      .setAlpha(0.7)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(WORLD_HEIGHT + 49);

    this.compassArrow = this.add
      .triangle(SPAWN_X, SPAWN_Y, 0, -11, 22, 0, 0, 11, 0xfde047, 0.98)
      .setStrokeStyle(2, 0x92400e)
      .setDepth(WORLD_HEIGHT + 50);

    this.compassLabel = this.add
      .text(SPAWN_X, SPAWN_Y, "", {
        fontFamily: "monospace",
        fontSize: "11px",
        fontStyle: "bold",
        color: "#fef08a",
        backgroundColor: "#09111ee0",
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(WORLD_HEIGHT + 51);

    this.promptText = this.add
      .text(SPAWN_X, SPAWN_Y - 56, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        fontStyle: "bold",
        color: "#fefce8",
        backgroundColor: "#0f172af0",
        padding: { x: 9, y: 5 },
      })
      .setOrigin(0.5)
      .setDepth(WORLD_HEIGHT + 60)
      .setVisible(false);
  }

  private buildInteractables(): void {
    // Trees & Rocks
    for (const node of this.cfg.engine.getResources()) {
      const texKey =
        node.kind === "tree"
          ? node.hasQuestion
            ? "ow-tree-ancient"
            : "ow-tree"
          : node.hasQuestion
          ? "ow-rock-rune"
          : "ow-rock";

      if (node.hasQuestion) {
        const aura = this.add
          .image(node.x, node.y, "ow-glow")
          .setTint(node.kind === "tree" ? 0xfbbf24 : 0x38bdf8)
          .setScale(0.95)
          .setAlpha(0.45)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(node.y - 2);
        this.tweens.add({
          targets: aura,
          scale: { from: 0.82, to: 1.15 },
          alpha: { from: 0.3, to: 0.65 },
          duration: 1600,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        });
        this.resourceAuras.set(node.id, aura);
      }

      const sprite = this.add
        .image(node.x, node.y, texKey)
        .setDepth(node.y)
        .setInteractive({ useHandCursor: true });

      // Subtle wind sway on trees
      if (node.kind === "tree") {
        this.tweens.add({
          targets: sprite,
          angle: { from: -1.8, to: 1.8 },
          duration: 2100 + (node.x % 700),
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        });
      }

      sprite.on("pointerdown", () => {
        if (this.nearestTarget?.id === node.id) {
          this.triggerInteract();
        }
      });
      this.resourceSprites.set(node.id, sprite);
    }

    // Question Shrines with vertical light beams & rotating magic circles
    for (const shrine of this.cfg.engine.getShrines()) {
      const ring = this.add
        .image(shrine.x, shrine.y + 18, "ow-magic-ring")
        .setTint(0x38bdf8)
        .setScale(0.62, 0.36)
        .setAlpha(0.65)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(shrine.y - 3);
      this.rotatingRings.push(ring);

      const beam = this.add
        .rectangle(shrine.x, shrine.y - 54, 24, 150, 0x38bdf8, 0.2)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(shrine.y - 1);
      this.tweens.add({
        targets: beam,
        alpha: { from: 0.12, to: 0.32 },
        scaleX: { from: 0.85, to: 1.15 },
        duration: 1400,
        yoyo: true,
        repeat: -1,
      });

      const sprite = this.add
        .image(shrine.x, shrine.y, "ow-shrine")
        .setDepth(shrine.y)
        .setInteractive({ useHandCursor: true });

      this.tweens.add({
        targets: sprite,
        y: shrine.y - 5,
        duration: 1500,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });

      sprite.on("pointerdown", () => {
        if (this.nearestTarget?.id === shrine.id) {
          this.triggerInteract();
        }
      });

      this.shrineVisuals.set(shrine.id, { sprite, beam, ring });
    }

    // Storyline Goblin Creeps (Q1-Q9 per chapter)
    const initialQuestTargetId = this.cfg.engine.getState().questTarget?.targetId;
    for (const goblin of this.cfg.engine.getGoblins()) {
      const isQuestTarget = goblin.id === initialQuestTargetId;
      const ring = this.add
        .image(goblin.x, goblin.y + 14, "ow-magic-ring")
        .setTint(0xfde047)
        .setScale(0.42, 0.24)
        .setAlpha(0.85)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(goblin.y - 2)
        .setVisible(isQuestTarget);
      this.rotatingRings.push(ring);

      const sprite = this.add
        .image(goblin.x, goblin.y, "ow-goblin")
        .setDepth(goblin.y)
        .setInteractive({ useHandCursor: true });

      this.tweens.add({
        targets: sprite,
        y: goblin.y - 4,
        duration: 950 + (goblin.stepIndex % 4) * 140,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });

      const badge = this.add
        .text(goblin.x, goblin.y - 30, `Q${goblin.stepIndex}`, {
          fontFamily: "monospace",
          fontSize: "10px",
          fontStyle: "bold",
          color: "#fef08a",
          backgroundColor: "#0f172ae0",
          padding: { x: 4, y: 1 },
        })
        .setOrigin(0.5)
        .setDepth(goblin.y + 5);

      sprite.on("pointerdown", () => {
        if (this.nearestTarget?.id === goblin.id) {
          this.triggerInteract();
        }
      });

      this.goblinVisuals.set(goblin.id, { sprite, ring, badge });
    }

    // Directional Boss Monsters on Elemental Arena Daises
    for (const monster of this.cfg.engine.getMonsters()) {
      const dirColorHex = DIRECTION_META[monster.direction].color;
      const dirColor = parseInt(dirColorHex.replace("#", ""), 16);

      // Boss arena stone platform
      const dais = this.add.graphics().setDepth(4);
      dais.fillStyle(0x0f172a, 0.85);
      dais.fillCircle(monster.x, monster.y + 20, 96);
      dais.lineStyle(3, dirColor, 0.6);
      dais.strokeCircle(monster.x, monster.y + 20, 96);
      dais.lineStyle(1.5, 0xf87171, 0.45);
      dais.strokeCircle(monster.x, monster.y + 20, 74);

      const ring = this.add
        .image(monster.x, monster.y + 20, "ow-magic-ring")
        .setTint(0xf43f5e)
        .setScale(1.35, 0.8)
        .setAlpha(0.75)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(monster.y - 3);
      this.rotatingRings.push(ring);

      const aura = this.add
        .image(monster.x, monster.y, "ow-glow")
        .setTint(dirColor)
        .setScale(1.9)
        .setAlpha(0.55)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(monster.y - 2);
      this.tweens.add({
        targets: aura,
        scale: { from: 1.7, to: 2.15 },
        alpha: { from: 0.4, to: 0.72 },
        duration: 1300,
        yoyo: true,
        repeat: -1,
      });

      const sprite = this.add
        .sprite(monster.x, monster.y, `ow-boss-${monster.boss.slug}-idle`)
        .setDisplaySize(124, 124)
        .setDepth(monster.y)
        .setInteractive({ useHandCursor: true });

      this.tweens.add({
        targets: sprite,
        y: monster.y - 9,
        duration: 1350,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });

      // Floating Nameplate + Live HP Bar
      this.add
        .text(
          monster.x,
          monster.y - 84,
          `⚔ ${monster.boss.name.toUpperCase()}`,
          {
            fontFamily: "monospace",
            fontSize: "12px",
            fontStyle: "bold",
            color: "#fecaca",
            backgroundColor: "#090d1ae6",
            padding: { x: 8, y: 3 },
          }
        )
        .setOrigin(0.5)
        .setDepth(monster.y + 12);

      const hpBg = this.add
        .rectangle(monster.x, monster.y - 64, 112, 10, 0x0f172a, 0.92)
        .setStrokeStyle(1.5, 0xf87171, 0.8)
        .setDepth(monster.y + 12);

      const hpFill = this.add
        .rectangle(monster.x - 54, monster.y - 64, 108, 6, 0xef4444, 1)
        .setOrigin(0, 0.5)
        .setDepth(monster.y + 13);

      const hpText = this.add
        .text(monster.x, monster.y - 51, `HP ${monster.hp}/${monster.maxHp}`, {
          fontFamily: "monospace",
          fontSize: "10px",
          color: "#fca5a5",
        })
        .setOrigin(0.5)
        .setDepth(monster.y + 13);

      sprite.on("pointerdown", () => {
        if (this.nearestTarget?.id === monster.id) {
          this.triggerInteract();
        }
      });

      this.monsterVisuals.set(monster.id, {
        sprite,
        aura,
        ring,
        hpBg,
        hpFill,
        hpText,
      });
    }
  }

  private buildTerrain(): void {
    // Rich tiled pixel-art biome floors
    this.add
      .tileSprite(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, WORLD_WIDTH, WORLD_HEIGHT, "ow-tile-base")
      .setDepth(0);

    // North: Whispering Pines (deep emerald forest floor)
    this.add
      .tileSprite(1200, 310, 1500, 620, "ow-tile-north")
      .setAlpha(0.92)
      .setDepth(1);

    // East: Numberland Quarry (volcanic slate & crystal veins)
    this.add
      .tileSprite(1950, 900, 900, 900, "ow-tile-east")
      .setAlpha(0.92)
      .setDepth(1);

    // South: Lexicon Ruins (mossy temple stone)
    this.add
      .tileSprite(1200, 1490, 1500, 620, "ow-tile-south")
      .setAlpha(0.92)
      .setDepth(1);

    // West: Astral Overlook (twilight starfield grass)
    this.add
      .tileSprite(450, 900, 900, 900, "ow-tile-west")
      .setAlpha(0.92)
      .setDepth(1);

    // Scenic biome landmarks (pools, crystals, ruins)
    const deco = this.add.graphics().setDepth(2);

    // North shimmering forest lakes
    deco.fillStyle(0x0ea5e9, 0.35);
    deco.fillEllipse(920, 340, 180, 90);
    deco.fillStyle(0x38bdf8, 0.25);
    deco.fillEllipse(920, 336, 140, 64);
    deco.fillStyle(0x0ea5e9, 0.35);
    deco.fillEllipse(1490, 290, 150, 80);

    // East glowing crystal fissures
    deco.lineStyle(4, 0x38bdf8, 0.45);
    deco.lineBetween(1680, 680, 1790, 740);
    deco.lineBetween(1790, 740, 1850, 660);
    deco.lineBetween(1880, 1120, 2040, 1080);

    // South ancient temple floor glyphs
    deco.lineStyle(2, 0xfbbf24, 0.28);
    deco.strokeRect(980, 1300, 440, 220);
    deco.strokeCircle(1200, 1410, 95);

    // West astral nebula starlight pools
    deco.fillStyle(0xa855f7, 0.24);
    deco.fillCircle(520, 710, 88);
    deco.fillStyle(0xc084fc, 0.2);
    deco.fillCircle(520, 710, 52);
    deco.fillStyle(0x6366f1, 0.24);
    deco.fillCircle(440, 1120, 78);

    // Beveled Cobblestone Roads radiating N / E / S / W
    this.add
      .tileSprite(SPAWN_X, WORLD_HEIGHT / 2, 92, WORLD_HEIGHT - 340, "ow-tile-road")
      .setDepth(3);
    this.add
      .tileSprite(WORLD_WIDTH / 2, SPAWN_Y, WORLD_WIDTH - 380, 92, "ow-tile-road")
      .setDepth(3);

    // Road glowing edge lines
    const roadEdges = this.add.graphics().setDepth(3);
    roadEdges.lineStyle(2, 0xd3bd86, 0.32);
    roadEdges.strokeRect(SPAWN_X - 46, 170, 92, WORLD_HEIGHT - 340);
    roadEdges.strokeRect(190, SPAWN_Y - 46, WORLD_WIDTH - 380, 92);

    // Animated markers make the southern main road readable at camera zoom.
    for (let y = SPAWN_Y + 190; y < WORLD_HEIGHT - 170; y += 110) {
      const marker = this.add.triangle(SPAWN_X, y, -9, -5, 9, -5, 0, 8, 0xfbbf24, 0.7).setDepth(4);
      this.tweens.add({ targets: marker, alpha: 0.25, y: y + 12,
        duration: 950, delay: (y - SPAWN_Y) * 2,
        yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    }

    // Each recovered Pine memory relights one lantern along the northern road.
    this.pineLanterns.length = 0;
    for (let step = 0; step < 9; step++) {
      const x = SPAWN_X + (step % 2 === 0 ? -35 : 35);
      const y = SPAWN_Y - 166 - step * 65;
      this.pineLanterns.push(
        this.add.circle(x, y, 7, 0x334155).setStrokeStyle(2, 0x94a3b8).setDepth(4)
      );
    }

    const { startX, endX, halfWidth, stones } = QUARRY_BRIDGE;
    this.add.rectangle((startX + endX) / 2, WORLD_HEIGHT / 2, endX - startX, WORLD_HEIGHT, 0x080f1c)
      .setStrokeStyle(2, 0x475569).setDepth(4);

    this.quarryBridgeSign = this.add.text(startX - 12, SPAWN_Y - halfWidth - 12, "", {
      fontFamily: "monospace",
      fontSize: "14px",
      color: "#e0f2fe",
      backgroundColor: "#0c2340",
      padding: { x: 8, y: 5 },
    }).setOrigin(1, 1).setDepth(6);

    this.quarryApproach = this.add.circle(0, 0, 29, 0x38bdf8, 0.15)
      .setStrokeStyle(2, 0x7dd3fc).setDepth(6).setVisible(false);
    this.quarryBeacon = this.add.circle(SPAWN_X + 1010, SPAWN_Y, 53, 0x38bdf8, 0.24)
      .setStrokeStyle(3, 0x7dd3fc).setDepth(6).setVisible(false);
    this.quarryStones.length = 0;
    const stoneWidth = (endX - startX) / stones;
    for (let index = 0; index < stones; index++) {
      this.quarryStones.push(
        this.add.rectangle(startX + (index + 0.5) * stoneWidth, SPAWN_Y,
          stoneWidth, halfWidth * 2, 0x94a3b8)
          .setStrokeStyle(1, 0x475569).setDepth(5).setVisible(false)
      );
    }

    // Central Sanctuary Camp Plaza
    const plaza = this.add.graphics().setDepth(4);
    plaza.fillStyle(0x1e293b, 0.96);
    plaza.fillCircle(SPAWN_X, SPAWN_Y, 146);
    plaza.lineStyle(4, 0xd3bd86, 0.65);
    plaza.strokeCircle(SPAWN_X, SPAWN_Y, 146);
    plaza.lineStyle(2, 0xfbbf24, 0.35);
    plaza.strokeCircle(SPAWN_X, SPAWN_Y, 120);

    const campRing = this.add
      .image(SPAWN_X, SPAWN_Y, "ow-magic-ring")
      .setTint(0xfbbf24)
      .setScale(1.85)
      .setAlpha(0.32)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(4);
    this.rotatingRings.push(campRing);

    // Flickering Central Campfire + Embers
    this.add.image(SPAWN_X, SPAWN_Y - 46, "ow-campfire").setDepth(SPAWN_Y - 46);
    const campGlow = this.add
      .image(SPAWN_X, SPAWN_Y - 48, "ow-glow")
      .setTint(0xf97316)
      .setScale(1.55)
      .setAlpha(0.6)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(SPAWN_Y - 45);
    this.fireGlows.push(campGlow);

    // Road Braziers / Torches with Additive Firelight
    const brazierCoords: Array<[number, number, number]> = [
      [SPAWN_X - 60, 720, 0x34d399],
      [SPAWN_X + 60, 720, 0x34d399],
      [SPAWN_X - 60, 470, 0x34d399],
      [SPAWN_X + 60, 470, 0x34d399],
      [1420, SPAWN_Y - 60, 0x38bdf8],
      [1420, SPAWN_Y + 60, 0x38bdf8],
      [1760, SPAWN_Y - 60, 0x38bdf8],
      [1760, SPAWN_Y + 60, 0x38bdf8],
      [SPAWN_X - 60, 1080, 0xfbbf24],
      [SPAWN_X + 60, 1080, 0xfbbf24],
      [SPAWN_X - 60, 1340, 0xfbbf24],
      [SPAWN_X + 60, 1340, 0xfbbf24],
      [980, SPAWN_Y - 60, 0xc084fc],
      [980, SPAWN_Y + 60, 0xc084fc],
      [640, SPAWN_Y - 60, 0xc084fc],
      [640, SPAWN_Y + 60, 0xc084fc],
    ];

    for (const [bx, by, tint] of brazierCoords) {
      this.add.image(bx, by, "ow-brazier").setDepth(by);
      const glow = this.add
        .image(bx, by - 12, "ow-glow")
        .setTint(tint)
        .setScale(0.95)
        .setAlpha(0.45)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(by + 1);
      this.fireGlows.push(glow);
    }

    // Biome Signposts around Sanctuary Camp
    const signs: Array<[number, number, string, string]> = [
      [SPAWN_X, SPAWN_Y - 108, "↑ NORTH · Whispering Pines (Science)", DIRECTION_META.north.color],
      [SPAWN_X + 215, SPAWN_Y, "→ EAST · Numberland Quarry (Math)", DIRECTION_META.east.color],
      [SPAWN_X, SPAWN_Y + 108, "↓ SOUTH · Lexicon Ruins (English)", DIRECTION_META.south.color],
      [SPAWN_X - 215, SPAWN_Y, "← WEST · Astral Overlook (Mixed)", DIRECTION_META.west.color],
    ];
    for (const [x, y, text, color] of signs) {
      this.add
        .text(x, y, text, {
          fontFamily: "monospace",
          fontSize: "12px",
          fontStyle: "bold",
          color,
          backgroundColor: "#060c17e6",
          padding: { x: 9, y: 4 },
        })
        .setOrigin(0.5)
        .setDepth(10);
    }
  }

  private buildAmbientParticles(): void {
    // Campfire rising embers
    this.add
      .particles(SPAWN_X, SPAWN_Y - 50, "ow-spark", {
        speedY: { min: -45, max: -15 },
        speedX: { min: -14, max: 14 },
        scale: { start: 0.9, end: 0 },
        alpha: { start: 0.95, end: 0 },
        tint: [0xfef08a, 0xf97316, 0xef4444],
        lifespan: { min: 700, max: 1400 },
        frequency: 110,
        blendMode: "ADD",
      })
      .setDepth(SPAWN_Y + 2);

    // World-wide drifting fireflies & astral starlight motes
    this.add
      .particles(0, 0, "ow-spark", {
        x: { min: 100, max: WORLD_WIDTH - 100 },
        y: { min: 100, max: WORLD_HEIGHT - 100 },
        speedX: { min: -18, max: 18 },
        speedY: { min: -24, max: -6 },
        scale: { start: 0.85, end: 0.1 },
        alpha: { start: 0.85, end: 0 },
        tint: [0xfef08a, 0x38bdf8, 0x34d399, 0xc084fc],
        lifespan: { min: 2600, max: 5200 },
        quantity: 2,
        frequency: 180,
        blendMode: "ADD",
      })
      .setDepth(WORLD_HEIGHT + 20);
  }

  private buildAtmosphereOverlay(): void {
    // Diagonal drifting cinematic sunbeam / god-ray shafts
    for (let i = 0; i < 3; i++) {
      const ray = this.add
        .rectangle(220 + i * 310, VIEW_HEIGHT / 2, 130, VIEW_HEIGHT * 1.5, 0xfef3c7, 0.045)
        .setAngle(-22)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScrollFactor(0)
        .setDepth(WORLD_HEIGHT + 90);
      this.tweens.add({
        targets: ray,
        x: ray.x + 70,
        alpha: { from: 0.025, to: 0.075 },
        duration: 4200 + i * 900,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });
    }

    // Subtle cinematic edge vignette fixed to camera
    this.add
      .image(VIEW_WIDTH / 2, VIEW_HEIGHT / 2, "ow-vignette")
      .setScrollFactor(0)
      .setDepth(WORLD_HEIGHT + 95)
      .setAlpha(0.68);
  }

  private syncVisualStates(): void {
    const snap = this.cfg.engine.getState();

    const recovered = snap.chapters.find((chapter) => chapter.direction === "north")?.goblinsDefeated ?? 0;
    this.pineLanterns.forEach((lamp, index) => {
      lamp.setFillStyle(index < recovered ? 0xfde68a : 0x334155);
    });

    if (!this.modalOpen) this.syncQuarryProgress(snap);

    // Sync hero position on respawn/reset
    if (Math.hypot(this.hero.x - snap.heroX, this.hero.y - snap.heroY) > 64) {
      this.virtualDx = 0;
      this.virtualDy = 0;
      this.walkBobPhase = 0;
      this.jumpRemaining = 0;
      this.dustCooldown = 0;
      this.isWalking = false;
      this.hero.setTexture(`ow-hero-${this.cfg.character.slug}-idle`)
        .setDisplaySize(68, 68).setAngle(0).setFlipX(false);
      this.hero.setPosition(snap.heroX, snap.heroY);
      this.cameras.main.flash(320, 255, 220, 140, false);
    }

    // Sync resources on reset
    for (const res of this.cfg.engine.getResources()) {
      const sprite = this.resourceSprites.get(res.id);
      const aura = this.resourceAuras.get(res.id);
      if (sprite && !res.harvested && !sprite.visible) {
        sprite.setVisible(true).setAlpha(1).setScale(1).setPosition(res.x, res.y);
      }
      if (aura) {
        aura.setVisible(!res.harvested);
      }
    }

    // Sync shrines
    for (const shrine of this.cfg.engine.getShrines()) {
      const vis = this.shrineVisuals.get(shrine.id);
      if (vis) {
        vis.sprite.setTexture(shrine.cleared ? "ow-shrine-cleared" : "ow-shrine");
        vis.beam.setFillStyle(shrine.cleared ? 0xfbbf24 : 0x38bdf8, shrine.cleared ? 0.28 : 0.2);
        vis.ring.setTint(shrine.cleared ? 0xfbbf24 : 0x38bdf8);
      }
    }

    // Sync goblin creeps
    const activeQuestId = snap.questTarget?.targetId;
    for (const goblin of this.cfg.engine.getGoblins()) {
      const vis = this.goblinVisuals.get(goblin.id);
      if (!vis) continue;
      if (goblin.defeated) {
        vis.sprite.setVisible(false);
        vis.ring.setVisible(false);
        vis.badge.setVisible(false);
      } else {
        vis.sprite.setVisible(true).setAlpha(1);
        vis.badge.setVisible(true);
        vis.ring.setVisible(goblin.id === activeQuestId);
      }
    }

    // Sync monsters & in-world HP bars
    for (const monster of this.cfg.engine.getMonsters()) {
      const vis = this.monsterVisuals.get(monster.id);
      if (!vis) continue;
      const pct = Math.max(0, monster.hp / Math.max(1, monster.maxHp));
      vis.hpFill.setDisplaySize(108 * pct, 6);
      vis.hpText.setText(monster.defeated ? "DEFEATED" : `HP ${monster.hp}/${monster.maxHp}`);
      if (monster.defeated) {
        vis.sprite.setTexture(`ow-boss-${monster.boss.slug}-defeat`).setAlpha(0.42);
        vis.aura.setVisible(false);
        vis.ring.setVisible(false);
      } else {
        vis.sprite.setTexture(`ow-boss-${monster.boss.slug}-idle`).setAlpha(1);
        vis.aura.setVisible(true);
        vis.ring.setVisible(true);
      }
    }

    // Trigger dramatic world VFX on new engine events
    if (snap.fxEvent && snap.fxEvent.seq !== this.lastFxSeq) {
      this.lastFxSeq = snap.fxEvent.seq;
      this.playFxEvent(snap.fxEvent);
    }
  }

  private syncQuarryProgress(snap: ReturnType<OpenWorldEngine["getState"]>): void {
    const quarryProgress = snap.chapters.find((chapter) => chapter.direction === "east")?.goblinsDefeated ?? 0;
    const bridgeLabel = quarryProgress >= QUARRY_BRIDGE.stones
      ? "Cross here →"
      : `Bridge ${quarryProgress}/${QUARRY_BRIDGE.stones}`;
    if (this.quarryBridgeSign.text !== bridgeLabel) this.quarryBridgeSign.setText(bridgeLabel);

    this.quarryStones.forEach((stone, index) => {
      const restored = index < quarryProgress;
      if (restored && !stone.visible && !this.reducedMotion) {
        stone.setAlpha(0.35).setScale(0.65, 0.8);
        this.tweens.add({
          targets: stone, alpha: 1, scaleX: 1, scaleY: 1,
          duration: 380, ease: "Cubic.easeOut",
        });
      }
      stone.setVisible(restored);
    });

    const quarryCleared = snap.chapters.some((chapter) => chapter.direction === "east" && chapter.bossDefeated);
    this.quarryBeacon.setVisible(quarryCleared);
  }

  private playFxEvent(evt: NonNullable<ReturnType<OpenWorldEngine["getState"]>["fxEvent"]>): void {
    if (this.reducedMotion) return;
    this.spawnFloatingText(evt.x, evt.y - 36, evt.text, evt.color);

    if (evt.kind === "hit" || evt.kind === "defeat") {
      const isDefeat = evt.kind === "defeat";
      this.playHeroCombatAction(evt.x, evt.y, isDefeat);
      this.recoilNearestEnemy(evt.x, evt.y);
      this.cameras.main.shake(isDefeat ? 420 : 180, isDefeat ? 0.012 : 0.006);
      if (isDefeat) {
        this.cameras.main.flash(360, 254, 240, 138, false);
      }

      // Energy blast sprite at monster
      const blastKey = `ow-fx-${this.cfg.character.slug}`;
      if (this.textures.exists(blastKey)) {
        const blast = this.add
          .image(evt.x, evt.y, blastKey)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setScale(0.35)
          .setDepth(WORLD_HEIGHT + 70);
        this.tweens.add({
          targets: blast,
          scale: isDefeat ? 2.4 : 1.5,
          alpha: 0,
          angle: 140,
          duration: isDefeat ? 650 : 380,
          ease: "Cubic.easeOut",
          onComplete: () => blast.destroy(),
        });
      }

      // Explosive spark burst
      const burst = this.add
        .particles(evt.x, evt.y, "ow-spark", {
          speed: { min: 60, max: isDefeat ? 260 : 160 },
          scale: { start: 1.3, end: 0 },
          alpha: { start: 1, end: 0 },
          tint: isDefeat ? [0xfde047, 0xf97316, 0xffffff] : [0xfb923c, 0xfef08a],
          lifespan: isDefeat ? 750 : 420,
          blendMode: "ADD",
          emitting: false,
        })
        .setDepth(WORLD_HEIGHT + 72);
      burst.explode(isDefeat ? 36 : 18);
      this.time.delayedCall(800, () => burst.destroy());
      return;
    }

    if (evt.kind === "goblin") {
      this.playHeroCombatAction(evt.x, evt.y, false);
      this.recoilNearestEnemy(evt.x, evt.y);
      this.cameras.main.shake(150, 0.005);
      const burst = this.add
        .particles(evt.x, evt.y, "ow-spark", {
          speed: { min: 55, max: 165 },
          scale: { start: 1.1, end: 0 },
          tint: [0x86efac, 0xfde047, 0xffffff],
          lifespan: 450,
          blendMode: "ADD",
          emitting: false,
        })
        .setDepth(WORLD_HEIGHT + 72);
      burst.explode(18);
      this.time.delayedCall(500, () => burst.destroy());
      return;
    }

    if (evt.kind === "shrine") {
      this.cameras.main.shake(140, 0.004);
      const burst = this.add
        .particles(evt.x, evt.y, "ow-spark", {
          speed: { min: 50, max: 180 },
          scale: { start: 1.2, end: 0 },
          tint: [0xfde047, 0x38bdf8, 0xffffff],
          lifespan: 650,
          blendMode: "ADD",
          emitting: false,
        })
        .setDepth(WORLD_HEIGHT + 72);
      burst.explode(24);
      this.time.delayedCall(700, () => burst.destroy());
      return;
    }

    if (evt.kind === "hurt") {
      this.cameras.main.shake(220, 0.008);
      this.cameras.main.flash(220, 239, 68, 68, false);
      if (this.hero) {
        this.hero.setTint(0xfca5a5);
        this.tweens.add({
          targets: this.hero,
          angle: this.hero.flipX ? 12 : -12,
          duration: 110,
          yoyo: true,
          repeat: 1,
          onComplete: () => {
            if (this.hero?.active) {
              this.hero.clearTint();
              this.hero.setAngle(0);
            }
          },
        });
      }
    }
  }

  private playHeroCombatAction(targetX: number, targetY: number, isVictory: boolean): void {
    if (!this.hero || this.reducedMotion) return;
    const slug = this.cfg.character.slug;
    const dir = targetX >= this.hero.x ? 1 : -1;
    this.hero.setFlipX(dir < 0);

    const attackKey = `ow-hero-${slug}-attack`;
    const victoryKey = `ow-hero-${slug}-victory`;
    const idleKey = `ow-hero-${slug}-idle`;
    if (this.textures.exists(attackKey)) {
      this.hero.setTexture(attackKey);
    }

    const color = parseInt(
      this.cfg.character.attackStyle.effectColorHex.replace("#", ""),
      16
    );
    const accent = Number.isNaN(color) ? 0x38bdf8 : color;

    // Lunge & swing/cast toward target
    this.tweens.add({
      targets: this.hero,
      angle: dir * 14,
      scaleX: this.hero.scaleX * 1.14,
      scaleY: this.hero.scaleY * 0.92,
      duration: 120,
      yoyo: true,
      ease: "Back.Out",
      onComplete: () => {
        if (!this.hero?.active) return;
        this.hero.setAngle(0);
        if (isVictory && this.textures.exists(victoryKey)) {
          this.hero.setTexture(victoryKey);
          this.time.delayedCall(900, () => {
            if (this.hero?.active && !this.isWalking && this.textures.exists(idleKey)) {
              this.hero.setTexture(idleKey);
            }
          });
        } else if (!this.isWalking && this.textures.exists(idleKey)) {
          this.hero.setTexture(idleKey);
        }
      },
    });

    // Sword crescent slash or class projectile streak from hero to target
    if (!this.cfg.character.attackStyle.projectile || slug === "swordsman") {
      const slash = this.add
        .graphics()
        .setPosition(this.hero.x + dir * 28, this.hero.y - 4)
        .setDepth(WORLD_HEIGHT + 74);
      slash.lineStyle(6, 0xffffff, 0.95);
      slash.beginPath();
      slash.arc(0, 0, 36, -Math.PI * 0.45, Math.PI * 0.42, false);
      slash.strokePath();
      slash.lineStyle(11, accent, 0.55);
      slash.beginPath();
      slash.arc(0, 0, 36, -Math.PI * 0.45, Math.PI * 0.42, false);
      slash.strokePath();
      slash.setScale(dir * 0.7, 0.7).setAngle(-50 * dir);
      this.tweens.add({
        targets: slash,
        angle: 44 * dir,
        scaleX: dir * 1.25,
        scaleY: 1.25,
        alpha: 0,
        duration: 240,
        ease: "Cubic.Out",
        onComplete: () => slash.destroy(),
      });
    } else {
      const bolt = this.add
        .circle(this.hero.x + dir * 24, this.hero.y - 4, 8, accent, 0.95)
        .setStrokeStyle(2.5, 0xffffff, 0.95)
        .setDepth(WORLD_HEIGHT + 74);
      this.tweens.add({
        targets: bolt,
        x: targetX,
        y: targetY,
        scale: 1.4,
        alpha: 0,
        duration: 220,
        ease: "Cubic.Out",
        onComplete: () => bolt.destroy(),
      });
    }
  }

  private recoilNearestEnemy(x: number, y: number): void {
    if (this.reducedMotion) return;
    let nearest: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite | null = null;
    let bestDist = 110;
    for (const vis of this.goblinVisuals.values()) {
      if (!vis.sprite.active || !vis.sprite.visible) continue;
      const d = Math.hypot(vis.sprite.x - x, vis.sprite.y - y);
      if (d < bestDist) {
        bestDist = d;
        nearest = vis.sprite;
      }
    }
    for (const vis of this.monsterVisuals.values()) {
      if (!vis.sprite.active || !vis.sprite.visible) continue;
      const d = Math.hypot(vis.sprite.x - x, vis.sprite.y - y);
      if (d < bestDist) {
        bestDist = d;
        nearest = vis.sprite;
      }
    }
    if (!nearest) return;
    const origX = nearest.x;
    nearest.setTint(0xfef08a);
    this.tweens.add({
      targets: nearest,
      x: origX + (origX >= this.hero.x ? 14 : -14),
      angle: 10,
      duration: 95,
      yoyo: true,
      repeat: 1,
      ease: "Quad.Out",
      onComplete: () => {
        if (nearest?.active) {
          nearest.x = origX;
          nearest.setAngle(0);
          nearest.clearTint();
        }
      },
    });
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: "monospace",
        fontSize: "16px",
        fontStyle: "bold",
        color,
        stroke: "#020617",
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(WORLD_HEIGHT + 80);

    this.tweens.add({
      targets: label,
      y: y - 54,
      alpha: 0,
      scale: 1.15,
      duration: 950,
      ease: "Cubic.easeOut",
      onComplete: () => label.destroy(),
    });
  }

  private animateHarvest(id: string, kind: "tree" | "rock", x: number, y: number): void {
    const sprite = this.resourceSprites.get(id);
    const aura = this.resourceAuras.get(id);
    if (aura) aura.setVisible(false);

    this.cameras.main.shake(120, 0.004);

    // Leaf / stone debris burst
    const burst = this.add
      .particles(x, y, "ow-spark", {
        speed: { min: 45, max: 155 },
        scale: { start: 1.15, end: 0 },
        tint: kind === "tree" ? [0x4ade80, 0x16a34a, 0xa16207] : [0x94a3b8, 0x38bdf8, 0xe2e8f0],
        lifespan: 520,
        blendMode: "ADD",
        emitting: false,
      })
      .setDepth(WORLD_HEIGHT + 72);
    burst.explode(16);
    this.time.delayedCall(560, () => burst.destroy());

    if (!sprite) return;
    this.tweens.add({
      targets: sprite,
      y: kind === "tree" ? sprite.y - 34 : sprite.y - 12,
      scaleX: kind === "tree" ? 0.78 : 1.22,
      scaleY: kind === "tree" ? 1.24 : 0.62,
      alpha: 0,
      duration: 360,
      ease: "Back.easeIn",
      onComplete: () => {
        sprite.setVisible(false);
      },
    });
  }

  private createWorldTextures(): void {
    const make = (
      key: string,
      w: number,
      h: number,
      draw: (g: Phaser.GameObjects.Graphics) => void
    ) => {
      if (this.textures.exists(key)) return;
      const g = this.make.graphics({ x: 0, y: 0 });
      draw(g);
      g.generateTexture(key, w, h);
      g.destroy();
    };

    // Soft radial glow texture
    make("ow-glow", 128, 128, (g) => {
      for (let i = 6; i >= 1; i--) {
        g.fillStyle(0xffffff, 0.09);
        g.fillCircle(64, 64, i * 10);
      }
    });

    // Spark particle
    make("ow-spark", 12, 12, (g) => {
      g.fillStyle(0xffffff, 1);
      g.fillCircle(6, 6, 4);
      g.fillStyle(0xffffff, 0.4);
      g.fillCircle(6, 6, 6);
    });

    // Rotating magic rune circle
    make("ow-magic-ring", 160, 160, (g) => {
      g.lineStyle(3, 0xffffff, 0.9);
      g.strokeCircle(80, 80, 72);
      g.lineStyle(1.5, 0xffffff, 0.6);
      g.strokeCircle(80, 80, 58);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        g.lineBetween(
          80 + Math.cos(a) * 58,
          80 + Math.sin(a) * 58,
          80 + Math.cos(a) * 72,
          80 + Math.sin(a) * 72
        );
        g.fillStyle(0xffffff, 0.9);
        g.fillCircle(80 + Math.cos(a + 0.39) * 65, 80 + Math.sin(a + 0.39) * 65, 3);
      }
    });

    // Goblin Creep Sprite
    make("ow-goblin", 48, 48, (g) => {
      // Shadow
      g.fillStyle(0x020617, 0.45);
      g.fillEllipse(24, 42, 26, 8);
      // Leather tunic body
      g.fillStyle(0x78350f, 1);
      g.fillRoundedRect(16, 22, 16, 16, 4);
      g.fillStyle(0x92400e, 1);
      g.fillRect(18, 24, 12, 4);
      // Pointy ears
      g.fillStyle(0x4d7c0f, 1);
      g.fillTriangle(8, 16, 16, 13, 16, 20);
      g.fillTriangle(40, 16, 32, 13, 32, 20);
      // Goblin head
      g.fillStyle(0x65a30d, 1);
      g.fillCircle(24, 16, 9);
      // Glowing yellow eyes
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(20, 15, 2.2);
      g.fillCircle(28, 15, 2.2);
      g.fillStyle(0x020617, 1);
      g.fillCircle(20, 15, 1);
      g.fillCircle(28, 15, 1);
      // Grin
      g.fillStyle(0xfefce8, 1);
      g.fillRect(20, 19, 8, 2);
      // Wooden club
      g.fillStyle(0x57361a, 1);
      g.fillRoundedRect(33, 18, 5, 16, 2);
      g.fillStyle(0x9ca3af, 1);
      g.fillCircle(35.5, 18, 3);
    });

    // Camera Vignette
    make("ow-vignette", VIEW_WIDTH, VIEW_HEIGHT, (g) => {
      g.lineStyle(90, 0x020617, 0.42);
      g.strokeRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      g.lineStyle(44, 0x020617, 0.65);
      g.strokeRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    });

    // Textured Ground Tiles
    make("ow-tile-base", 96, 96, (g) => {
      g.fillStyle(0x132c24, 1);
      g.fillRect(0, 0, 96, 96);
      g.fillStyle(0x1a3b30, 0.7);
      g.fillRect(8, 12, 18, 10);
      g.fillRect(54, 48, 24, 14);
      g.fillStyle(0x225140, 0.65);
      g.fillRect(20, 68, 4, 9);
      g.fillRect(72, 18, 4, 8);
      g.fillStyle(0x0d1f19, 0.5);
      g.fillCircle(44, 30, 5);
    });

    make("ow-tile-north", 96, 96, (g) => {
      g.fillStyle(0x0f2e24, 1);
      g.fillRect(0, 0, 96, 96);
      g.fillStyle(0x164636, 0.8);
      g.fillCircle(24, 24, 16);
      g.fillCircle(72, 68, 18);
      g.fillStyle(0x34d399, 0.35);
      g.fillCircle(18, 72, 2);
      g.fillCircle(78, 22, 2);
    });

    make("ow-tile-east", 96, 96, (g) => {
      g.fillStyle(0x1e293b, 1);
      g.fillRect(0, 0, 96, 96);
      g.fillStyle(0x2a374b, 0.85);
      g.fillRoundedRect(6, 8, 38, 30, 6);
      g.fillRoundedRect(50, 48, 40, 36, 6);
      g.fillStyle(0x38bdf8, 0.25);
      g.fillRect(44, 22, 14, 2);
    });

    make("ow-tile-south", 96, 96, (g) => {
      g.fillStyle(0x1f2b26, 1);
      g.fillRect(0, 0, 96, 96);
      g.lineStyle(1, 0x33413c, 0.8);
      g.strokeRect(2, 2, 44, 44);
      g.strokeRect(48, 48, 44, 44);
      g.fillStyle(0x2d4a3a, 0.6);
      g.fillCircle(46, 46, 8);
    });

    make("ow-tile-west", 96, 96, (g) => {
      g.fillStyle(0x171d36, 1);
      g.fillRect(0, 0, 96, 96);
      g.fillStyle(0x242c52, 0.75);
      g.fillCircle(30, 60, 18);
      g.fillStyle(0xc084fc, 0.45);
      g.fillCircle(16, 20, 2);
      g.fillCircle(78, 42, 2);
      g.fillStyle(0x38bdf8, 0.45);
      g.fillCircle(62, 80, 2);
    });

    make("ow-tile-road", 64, 64, (g) => {
      g.fillStyle(0x334155, 1);
      g.fillRect(0, 0, 64, 64);
      g.fillStyle(0x475569, 0.9);
      g.fillRoundedRect(4, 4, 26, 24, 4);
      g.fillRoundedRect(34, 6, 26, 22, 4);
      g.fillRoundedRect(6, 34, 24, 24, 4);
      g.fillRoundedRect(34, 32, 26, 26, 4);
      g.fillStyle(0x64748b, 0.45);
      g.fillRect(8, 8, 12, 4);
      g.fillRect(38, 36, 12, 4);
    });

    // Campfire & Road Brazier
    make("ow-campfire", 48, 44, (g) => {
      g.fillStyle(0x78350f, 1);
      g.fillRoundedRect(8, 28, 32, 8, 3);
      g.fillRoundedRect(12, 22, 24, 8, 3);
      g.fillStyle(0xea580c, 1);
      g.fillTriangle(24, 4, 12, 28, 36, 28);
      g.fillStyle(0xfef08a, 1);
      g.fillTriangle(24, 12, 18, 28, 30, 28);
    });

    make("ow-brazier", 28, 40, (g) => {
      g.fillStyle(0x020617, 0.4);
      g.fillEllipse(14, 36, 22, 8);
      g.fillStyle(0x475569, 1);
      g.fillRect(10, 16, 8, 20);
      g.fillStyle(0x64748b, 1);
      g.fillRoundedRect(5, 12, 18, 8, 3);
      g.fillStyle(0xfbbf24, 1);
      g.fillTriangle(14, 2, 8, 14, 20, 14);
    });

    // Detailed Multi-Tier Pixel Trees
    make("ow-tree", 72, 88, (g) => {
      g.fillStyle(0x020617, 0.45);
      g.fillEllipse(36, 78, 52, 16);
      g.fillStyle(0x5c2b12, 1);
      g.fillRect(29, 54, 14, 24);
      g.fillStyle(0x7c3f1c, 1);
      g.fillRect(31, 54, 5, 22);
      // 3 lush foliage tiers
      g.fillStyle(0x0f5132, 1);
      g.fillTriangle(36, 26, 6, 62, 66, 62);
      g.fillStyle(0x15803d, 1);
      g.fillTriangle(36, 14, 12, 48, 60, 48);
      g.fillStyle(0x22c55e, 1);
      g.fillTriangle(36, 4, 18, 32, 54, 32);
      g.fillStyle(0x4ade80, 0.65);
      g.fillTriangle(34, 8, 24, 26, 38, 26);
    });

    make("ow-tree-ancient", 76, 92, (g) => {
      g.fillStyle(0x020617, 0.45);
      g.fillEllipse(38, 82, 54, 16);
      g.fillStyle(0x6b3216, 1);
      g.fillRect(31, 56, 14, 26);
      g.fillStyle(0x065f46, 1);
      g.fillTriangle(38, 26, 6, 64, 70, 64);
      g.fillStyle(0x059669, 1);
      g.fillTriangle(38, 14, 12, 50, 64, 50);
      g.fillStyle(0x10b981, 1);
      g.fillTriangle(38, 4, 18, 34, 58, 34);
      // Glowing spirit runes on canopy
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(38, 28, 5);
      g.fillCircle(28, 46, 3);
      g.fillCircle(49, 44, 3);
    });

    // Detailed Rocks & Runic Boulders
    make("ow-rock", 56, 48, (g) => {
      g.fillStyle(0x020617, 0.45);
      g.fillEllipse(28, 40, 48, 14);
      g.fillStyle(0x475569, 1);
      g.fillRoundedRect(6, 12, 44, 28, 10);
      g.fillStyle(0x64748b, 1);
      g.fillRoundedRect(8, 12, 34, 18, 8);
      g.fillStyle(0x94a3b8, 0.8);
      g.fillRoundedRect(12, 14, 18, 8, 4);
      g.fillStyle(0x22c55e, 0.75);
      g.fillCircle(38, 22, 6);
    });

    make("ow-rock-rune", 58, 50, (g) => {
      g.fillStyle(0x020617, 0.45);
      g.fillEllipse(29, 42, 48, 14);
      g.fillStyle(0x334155, 1);
      g.fillRoundedRect(6, 10, 46, 32, 10);
      g.lineStyle(2, 0x38bdf8, 0.9);
      g.strokeRoundedRect(8, 12, 42, 28, 9);
      g.fillStyle(0x7dd3fc, 1);
      g.fillRect(26, 16, 6, 18);
      g.fillRect(20, 22, 18, 5);
    });

    // Question Shrines
    make("ow-shrine", 54, 68, (g) => {
      g.fillStyle(0x020617, 0.45);
      g.fillEllipse(27, 60, 42, 12);
      g.fillStyle(0x1e293b, 1);
      g.fillRoundedRect(12, 14, 30, 46, 7);
      g.lineStyle(2.5, 0x38bdf8, 1);
      g.strokeRoundedRect(12, 14, 30, 46, 7);
      g.fillStyle(0x38bdf8, 1);
      g.fillTriangle(27, 2, 19, 18, 35, 18);
      g.fillStyle(0xe0f2fe, 1);
      g.fillCircle(27, 34, 8);
    });

    make("ow-shrine-cleared", 54, 68, (g) => {
      g.fillStyle(0x020617, 0.45);
      g.fillEllipse(27, 60, 42, 12);
      g.fillStyle(0x1e293b, 1);
      g.fillRoundedRect(12, 14, 30, 46, 7);
      g.lineStyle(2.5, 0xfbbf24, 1);
      g.strokeRoundedRect(12, 14, 30, 46, 7);
      g.fillStyle(0xfbbf24, 1);
      g.fillTriangle(27, 2, 19, 18, 35, 18);
      g.fillStyle(0xfef9c3, 1);
      g.fillCircle(27, 34, 8);
    });
  }

  update(time: number, delta: number): void {
    const snap = this.cfg.engine.getState();

    // Rotate magic circles & flicker firelights
    for (const ring of this.rotatingRings) {
      ring.rotation += delta * 0.00055;
    }
    for (let i = 0; i < this.fireGlows.length; i++) {
      const glow = this.fireGlows[i]!;
      glow.alpha = 0.4 + Math.sin(time * 0.006 + i * 1.3) * 0.14;
    }

    let moving = false;
    if (!snap.encounter && !this.modalOpen) {
      let dx = this.virtualDx;
      let dy = this.virtualDy;

      if (this.cursors) {
        if (this.cursors.left.isDown || this.wasd?.left.isDown) dx -= 1;
        if (this.cursors.right.isDown || this.wasd?.right.isDown) dx += 1;
        if (this.cursors.up.isDown || this.wasd?.up.isDown) dy -= 1;
        if (this.cursors.down.isDown || this.wasd?.down.isDown) dy += 1;
      }

      if (dx !== 0 || dy !== 0) {
        moving = true;
        const len = Math.max(1, Math.hypot(dx, dy));
        const dt = Math.min(delta, 50) / 1000;
        const nextX = Phaser.Math.Clamp(
          this.hero.x + (dx / len) * HERO_SPEED * dt,
          44,
          WORLD_WIDTH - 44
        );
        const nextY = Phaser.Math.Clamp(
          this.hero.y + (dy / len) * HERO_SPEED * dt,
          44,
          WORLD_HEIGHT - 44
        );
        const { startX, endX, halfWidth } = QUARRY_BRIDGE;
        const bridgeReady = this.quarryStones.every((stone) => stone.visible);
        const canStandAt = (x: number, y: number) =>
          x <= startX || x >= endX || (bridgeReady && Math.abs(y - SPAWN_Y) <= halfWidth - 8);
        if (canStandAt(nextX, this.hero.y)) this.hero.x = nextX;
        if (canStandAt(this.hero.x, nextY)) this.hero.y = nextY;
        if (dx < 0) this.hero.setFlipX(true);
        if (dx > 0) this.hero.setFlipX(false);

        // Running footstep dust puffs + class energy sparks
        this.dustCooldown -= delta;
        if (this.dustCooldown <= 0) {
          this.dustCooldown = 105;
          const dirSign = this.hero.flipX ? 1 : -1;
          const dust = this.add
            .circle(this.hero.x + dirSign * 10, this.hero.y + 24, 5, 0xe2e8f0, 0.58)
            .setDepth(this.hero.y - 3);
          this.tweens.add({
            targets: dust,
            x: dust.x + dirSign * 14,
            y: dust.y - 4,
            scale: 2.2,
            alpha: 0,
            duration: 320,
            onComplete: () => dust.destroy(),
          });

          if (!this.reducedMotion) {
            const accentColor = parseInt(
              this.cfg.character.attackStyle.effectColorHex.replace("#", ""),
              16
            );
            const spark = this.add
              .circle(
                this.hero.x + dirSign * 8,
                this.hero.y + 20,
                3,
                Number.isNaN(accentColor) ? 0x38bdf8 : accentColor,
                0.85
              )
              .setDepth(this.hero.y - 2);
            this.tweens.add({
              targets: spark,
              x: spark.x + dirSign * 18,
              y: spark.y - 10,
              scale: 0.2,
              alpha: 0,
              duration: 280,
              onComplete: () => spark.destroy(),
            });
          }
        }
      }

      if (this.interactKey && Phaser.Input.Keyboard.JustDown(this.interactKey)) {
        this.triggerInteract();
      }
      if (this.spaceKey && Phaser.Input.Keyboard.JustDown(this.spaceKey)) this.triggerJump();
    }

    // Hero running vs idle pose, stride bounce & forward lean
    if (moving !== this.isWalking) {
      this.isWalking = moving;
      this.hero.setTexture(
        `ow-hero-${this.cfg.character.slug}-${moving ? "walk" : "idle"}`
      );
    }
    let runStrideLift = 0;
    if (moving) {
      this.walkBobPhase += delta * 0.018;
      if (!this.reducedMotion) {
        runStrideLift = Math.abs(Math.sin(this.walkBobPhase)) * 2.5;
        this.hero.setDisplaySize(
          68 + Math.sin(this.walkBobPhase * 2) * 3,
          68 - Math.sin(this.walkBobPhase * 2) * 3
        );
      } else {
        this.hero.setDisplaySize(68, 68);
      }
    } else {
      const breath = this.reducedMotion ? 0 : Math.sin(time * 0.0035) * 1.2;
      this.hero.setDisplaySize(68 - breath * 0.4, 68 + breath);
    }

    const wasJumping = this.jumpRemaining > 0;
    this.jumpRemaining = Math.max(0, this.jumpRemaining - delta);
    if (wasJumping && this.jumpRemaining === 0 && !this.reducedMotion) {
      const landRing = this.add
        .ellipse(this.hero.x, this.hero.y + 24, 34, 12, 0xe2e8f0, 0)
        .setStrokeStyle(2.5, 0xf8fafc, 0.75)
        .setDepth(this.hero.y - 2);
      this.tweens.add({
        targets: landRing,
        scaleX: 1.8,
        scaleY: 1.5,
        alpha: 0,
        duration: 240,
        ease: "Quad.Out",
        onComplete: () => landRing.destroy(),
      });
    }
    const jumpHeight = Math.sin(Math.PI * this.jumpRemaining / 420) * 32;
    const totalLift = jumpHeight + (this.jumpRemaining > 0 ? 0 : runStrideLift);
    this.hero.setOrigin(0.5, 0.5 + totalLift / this.hero.displayHeight);
    this.heroShadow.setAlpha(1 - totalLift / 55);
    const leanAngle = this.hero.flipX ? -4 : 4;
    this.hero.setAngle(
      moving && !this.reducedMotion
        ? leanAngle + Math.sin(this.walkBobPhase) * 3
        : 0
    );
    this.heroShadow.setScale(
      moving && !this.reducedMotion
        ? Math.max(0.86, 1 - runStrideLift * 0.03)
        : 1
    );
    this.heroAura.setAlpha(0.36 + Math.sin(time * 0.004) * 0.09);
    this.heroAura.setPosition(this.hero.x, this.hero.y + 20).setDepth(this.hero.y - 2);
    this.heroShadow.setPosition(this.hero.x, this.hero.y + 25).setDepth(this.hero.y - 1);
    this.hero.setDepth(this.hero.y);

    // Proximity prompt
    this.nearestTarget = this.findNearestTarget(this.hero.x, this.hero.y);
    const target = this.nearestTarget;
    const quarryTarget = target?.id.startsWith("goblin-east-") || target?.id === "monster-east";
    this.quarryApproach.setVisible(Boolean(quarryTarget && !snap.encounter));
    if (target && quarryTarget) {
      this.quarryApproach.setPosition(target.x, target.y + 12)
        .setScale(this.reducedMotion ? 1 : 1 + Math.sin(time / 175) * 0.09);
    }
    if (this.nearestTarget && !snap.encounter) {
      this.promptText
        .setText(`[E] ${this.nearestTarget.label}`)
        .setPosition(this.nearestTarget.x, this.nearestTarget.y - 54)
        .setVisible(true);
    } else {
      this.promptText.setVisible(false);
    }

    const nextPrompt = this.nearestTarget ? this.nearestTarget.label : null;
    const movedDist = Math.hypot(
      this.hero.x - this.lastHudX,
      this.hero.y - this.lastHudY
    );
    if (
      nextPrompt !== this.lastHudPrompt ||
      (movedDist >= 14 && time - this.lastHudSyncAt >= 120)
    ) {
      this.lastHudSyncAt = time;
      this.lastHudX = this.hero.x;
      this.lastHudY = this.hero.y;
      this.lastHudPrompt = nextPrompt;
      this.cfg.engine.updateHeroPosition(
        this.hero.x,
        this.hero.y,
        nextPrompt
      );
    }

    // Orbiting quest navigation arrow (guides to next Goblin Q1-Q9 or Boss Q10)
    const questTarget = this.cfg.engine.getState().questTarget;
    if (questTarget) {
      const orbitDist = 64;
      const ax = this.hero.x + Math.cos(questTarget.angleRad) * orbitDist;
      const ay = this.hero.y + Math.sin(questTarget.angleRad) * orbitDist;
      const isBossTarget = questTarget.kind === "monster";
      this.compassGlow
        .setVisible(true)
        .setTint(isBossTarget ? 0xf87171 : 0xfbbf24)
        .setPosition(ax, ay);
      this.compassArrow
        .setVisible(true)
        .setFillStyle(isBossTarget ? 0xf87171 : 0xfde047, 0.98)
        .setPosition(ax, ay)
        .setRotation(questTarget.angleRad);
      this.compassLabel
        .setVisible(true)
        .setText(
          `${questTarget.arrow} ${
            isBossTarget ? "BOSS" : `Q${questTarget.stepNumber}/10`
          } · ${questTarget.distanceMeters}m`
        )
        .setPosition(ax, ay + 20);
    } else {
      this.compassGlow.setVisible(false);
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

    for (const goblin of this.cfg.engine.getGoblins()) {
      if (goblin.defeated) continue;
      const dist = Math.hypot(goblin.x - hx, goblin.y - hy);
      if (dist <= INTERACT_RADIUS && (!best || dist < best.dist)) {
        best = {
          kind: "goblin",
          id: goblin.id,
          label: `Battle ${goblin.name}`,
          dist,
          x: goblin.x,
          y: goblin.y,
        };
      }
    }

    for (const monster of this.cfg.engine.getMonsters()) {
      if (monster.defeated) continue;
      const dist = Math.hypot(monster.x - hx, monster.y - hy);
      if (dist <= INTERACT_RADIUS + 26 && (!best || dist < best.dist)) {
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
