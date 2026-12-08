import * as Phaser from "phaser";
import type { BossCharacterDefinition } from "@/modules/bosses/registry";
import type { PlayableCharacterDefinition } from "@/modules/characters/registry";
import { BossAnimationController } from "../animations/BossAnimationController";
import { questSfx } from "../audio/sound-effects";
import type { QuestRunEngine, RunEvent, RunState } from "./engine";

export const RUN_WIDTH = 800;
export const RUN_HEIGHT = 420;

const GROUND_H = 58;
const GROUND_Y = RUN_HEIGHT - GROUND_H;
const HERO_X = 186;
const HERO_SCALE = 0.5;
const FLAP_VELOCITY = -305;
const HERO_GRAVITY = 940;
const GAP = 162;
const SPAWN_MS = 1720;
const BASE_SPEED = 172;
const PIPE_W = 58;
const PIPE_CAP_W = 66;
const PIPE_CAP_H = 22;

type HeroPose = "idle" | "jump" | "attack" | "hurt" | "victory";

interface MysteryBlockGate {
  block: Phaser.Physics.Arcade.Image;
  glow: Phaser.GameObjects.Arc;
  glyph: Phaser.GameObjects.Text;
  baseY: number;
  phase: number;
  difficulty: "easy" | "hard";
  triggered: boolean;
}

export interface QuestRunSceneConfig {
  engine: QuestRunEngine;
  character: PlayableCharacterDefinition;
  boss: BossCharacterDefinition;
  reducedMotion: boolean;
  onReady?: () => void;
}

function hexToInt(hex: string, fallback = 0x38bdf8): number {
  const parsed = Number.parseInt(hex.replace("#", ""), 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export class QuestRunScene extends Phaser.Scene {
  private readonly cfg: QuestRunSceneConfig;
  private hero!: Phaser.Physics.Arcade.Sprite;
  private boss!: Phaser.GameObjects.Sprite;
  private bossPlatform!: Phaser.GameObjects.Image;
  private bossHpFill!: Phaser.GameObjects.Rectangle;
  private bossHpLabel!: Phaser.GameObjects.Text;
  private bossCtl: BossAnimationController | null = null;
  private obstacles!: Phaser.Physics.Arcade.Group;
  private gates: MysteryBlockGate[] = [];
  private far!: Phaser.GameObjects.TileSprite;
  private near!: Phaser.GameObjects.TileSprite;
  private clouds!: Phaser.GameObjects.TileSprite;
  private ground!: Phaser.GameObjects.TileSprite;
  private hoverTween: Phaser.Tweens.Tween | null = null;
  private spawnTimer = 950;
  private spawnIndex = 0;
  private gateCount = 0;
  private lastGapY = RUN_HEIGHT / 2 - 36;
  private invulnerableUntil = 0;
  private poseToken = 0;
  private lastEventSeq = 0;
  private lastResetSeq = 0;
  private prevStatus: RunState["status"] = "ready";
  private unsubscribe: (() => void) | null = null;

  constructor(config: QuestRunSceneConfig) {
    super({ key: "QuestRunScene" });
    this.cfg = config;
  }

  private get speed(): number {
    return this.cfg.reducedMotion ? BASE_SPEED * 0.78 : BASE_SPEED;
  }

  preload(): void {
    const { character, boss } = this.cfg;
    for (const pose of ["idle", "jump", "attack", "hurt", "victory"] as const) {
      const key = `${character.slug}-${pose}`;
      if (!this.textures.exists(key)) {
        this.load.image(key, character.poses[pose]);
      }
    }
    for (const pose of ["idle", "attack", "hurt", "defeat"] as const) {
      const key = `${boss.slug}-${pose}`;
      if (!this.textures.exists(key)) {
        this.load.image(key, boss.poses[pose]);
      }
    }
    const charFx = `effect-char-${character.slug}`;
    if (!this.textures.exists(charFx)) {
      this.load.image(charFx, character.attackStyle.effectTexturePath);
    }
    const bossFx = `effect-boss-${boss.slug}`;
    if (!this.textures.exists(bossFx)) {
      this.load.image(bossFx, boss.effectTexturePath);
    }
  }

  create(): void {
    this.makeTextures();
    this.applyPixelFiltering();

    // Classic vibrant sky-to-horizon 2D platformer backdrop
    const sky = this.add.graphics().setDepth(-10);
    sky.fillGradientStyle(0x162b4d, 0x162b4d, 0x3b6ea5, 0x3b6ea5, 1);
    sky.fillRect(0, 0, RUN_WIDTH, RUN_HEIGHT);
    this.add.circle(635, 74, 32, 0xfef08a, 0.92).setDepth(-9.5);
    this.add.circle(635, 74, 46, 0xfef08a, 0.14).setDepth(-9.6);

    this.clouds = this.add
      .tileSprite(0, 0, RUN_WIDTH, RUN_HEIGHT, "qr-clouds")
      .setOrigin(0)
      .setDepth(-9);
    this.far = this.add
      .tileSprite(0, 0, RUN_WIDTH, RUN_HEIGHT, "qr-far")
      .setOrigin(0)
      .setDepth(-8);
    this.near = this.add
      .tileSprite(0, 0, RUN_WIDTH, RUN_HEIGHT, "qr-near")
      .setOrigin(0)
      .setDepth(-6);
    this.ground = this.add
      .tileSprite(0, GROUND_Y, RUN_WIDTH, GROUND_H, "qr-ground")
      .setOrigin(0)
      .setDepth(4);

    this.obstacles = this.physics.add.group({
      allowGravity: false,
      immovable: true,
    });

    // Playable Hero
    this.hero = this.physics.add
      .sprite(HERO_X, RUN_HEIGHT / 2 - 18, `${this.cfg.character.slug}-idle`)
      .setScale(HERO_SCALE)
      .setDepth(6);
    const heroBody = this.hero.body as Phaser.Physics.Arcade.Body;
    heroBody.setAllowGravity(false);
    heroBody.setSize(54, 80);
    heroBody.setOffset(37, 28);

    // Floating Mario-brick dais + Kalaban Boss on the right
    this.bossPlatform = this.add
      .image(RUN_WIDTH - 96, GROUND_Y - 12, "qr-boss-dais")
      .setDepth(4.5);

    const bossScale = 0.76;
    this.boss = this.add
      .sprite(RUN_WIDTH - 96, GROUND_Y - 16, `${this.cfg.boss.slug}-idle`)
      .setOrigin(0.5, 0.95)
      .setScale(bossScale)
      .setDepth(5);
    this.bossCtl = new BossAnimationController({
      scene: this,
      sprite: this.boss,
      boss: this.cfg.boss,
      baseScale: bossScale,
      baseX: this.boss.x,
      baseY: this.boss.y,
      reducedMotion: this.cfg.reducedMotion,
    });
    this.bossCtl.playState("idle", { force: true });

    this.boss.setInteractive({ useHandCursor: true });
    this.boss.on("pointerdown", () => {
      if (this.bossCtl?.getState() !== "idle") return;
      questSfx.wrongCounter();
      this.bossCtl?.playReaction("taunt");
    });

    // Menacing pulsing villain aura on the boss dais
    if (!this.cfg.reducedMotion) {
      const bossColor = hexToInt(this.cfg.boss.effectColorHex);
      const bossAura = this.add
        .circle(this.boss.x, this.boss.y - 54, 48, bossColor, 0.14)
        .setStrokeStyle(2.5, bossColor, 0.55)
        .setDepth(4.2);
      this.tweens.add({
        targets: bossAura,
        scale: 1.24,
        alpha: 0.28,
        duration: 950,
        yoyo: true,
        repeat: -1,
        ease: "Sine.InOut",
      });
    }

    // In-canvas floating Kalaban XP/HP bar directly above the Boss
    const barY = 38;
    const barX = RUN_WIDTH - 104;
    this.add
      .rectangle(barX, barY, 148, 28, 0x09111f, 0.86)
      .setStrokeStyle(1.5, 0x475569, 0.9)
      .setDepth(9);
    this.bossHpLabel = this.add
      .text(barX, barY - 6, `${this.cfg.boss.name} · 100 XP`, {
        fontFamily: "system-ui, sans-serif",
        fontSize: "10px",
        fontStyle: "bold",
        color: "#f8fafc",
      })
      .setOrigin(0.5)
      .setDepth(9.2);
    this.add
      .rectangle(barX - 64, barY + 6, 128, 6, 0x1e293b, 1)
      .setOrigin(0, 0.5)
      .setDepth(9.1);
    this.bossHpFill = this.add
      .rectangle(barX - 64, barY + 6, 128, 6, 0xf43f5e, 1)
      .setOrigin(0, 0.5)
      .setDepth(9.2);

    this.physics.add.overlap(this.hero, this.obstacles, () =>
      this.onObstacleTouched()
    );

    this.input.on("pointerdown", () => this.flap());
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.addCapture([
        Phaser.Input.Keyboard.KeyCodes.SPACE,
        Phaser.Input.Keyboard.KeyCodes.UP,
      ]);
      keyboard.on("keydown-SPACE", () => this.flap());
      keyboard.on("keydown-UP", () => this.flap());
      keyboard.on("keydown-W", () => this.flap());
      keyboard.on("keydown-R", () => this.cfg.engine.reset());
      keyboard.on("keydown-Q", () => this.cfg.engine.triggerChargedSpecial());
    }

    const initial = this.cfg.engine.getState();
    this.lastResetSeq = initial.resetSeq;
    this.lastEventSeq = initial.lastEvent?.seq ?? 0;
    this.prevStatus = initial.status;
    this.syncBossBar(initial);
    this.startHover();

    this.unsubscribe = this.cfg.engine.subscribe(() =>
      this.onState(this.cfg.engine.getState())
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanup());

    this.cfg.onReady?.();
  }

  public triggerFlapFromUi(): void {
    this.flap();
  }

  update(time: number, delta: number): void {
    const state = this.cfg.engine.getState();
    if (state.status !== "running") return;

    const dt = delta / 1000;
    this.clouds.tilePositionX += this.speed * dt * 0.08;
    this.far.tilePositionX += this.speed * dt * 0.16;
    this.near.tilePositionX += this.speed * dt * 0.38;
    this.ground.tilePositionX += this.speed * dt;

    this.spawnTimer += delta;
    if (this.spawnTimer >= SPAWN_MS) {
      this.spawnTimer = 0;
      this.spawnNext();
    }

    const body = this.hero.body as Phaser.Physics.Arcade.Body;
    this.hero.setAngle(Phaser.Math.Clamp(body.velocity.y * 0.065, -22, 30));

    // Continuous motion trail behind hero while running/flying
    if (!this.cfg.reducedMotion && Math.floor(time / 110) !== Math.floor((time - delta) / 110)) {
      const color = hexToInt(this.cfg.character.attackStyle.effectColorHex);
      const trail = this.add
        .circle(this.hero.x - 16, this.hero.y + 4, 4.5, color, 0.55)
        .setDepth(5.5);
      this.tweens.add({
        targets: trail,
        x: trail.x - 28,
        scale: 0.15,
        alpha: 0,
        duration: 260,
        ease: "Quad.Out",
        onComplete: () => trail.destroy(),
      });
    }

    if (this.hero.y > GROUND_Y - 28) {
      this.hero.y = GROUND_Y - 28;
      body.setVelocityY(-265);
      this.onObstacleTouched();
    }
    if (this.hero.y < 24) {
      this.hero.y = 24;
      body.setVelocityY(0);
    }

    // Bob Mario-style ? and ★ Mystery Blocks & trigger pop-up when hero reaches them
    for (const gate of this.gates) {
      if (!gate.block.active) continue;
      const bobOffset = this.cfg.reducedMotion
        ? 0
        : Math.sin(time * 0.005 + gate.phase) * 9;
      gate.block.y = gate.baseY + bobOffset;
      gate.glow.setPosition(gate.block.x, gate.block.y);
      gate.glyph.setPosition(gate.block.x, gate.block.y);

      const distX = Math.abs(gate.block.x - this.hero.x);
      const distY = Math.abs(gate.block.y - this.hero.y);
      const touched = distX < 42 && distY < 66;
      const passed = gate.block.x < this.hero.x - 10;

      if (!gate.triggered && (touched || passed)) {
        gate.triggered = true;
        questSfx.blockPop(gate.difficulty === "hard");
        this.popMysteryBlock(gate);
        this.cfg.engine.openGate(gate.difficulty);
        break;
      }
    }

    this.gates = this.gates.filter((gate) => gate.block.active);
    for (const child of this.obstacles.getChildren()) {
      const obj = child as Phaser.GameObjects.GameObject & { x: number };
      if (obj.x < -140) obj.destroy();
    }
    for (const gate of this.gates) {
      if (gate.block.x < -120) {
        gate.block.destroy();
        gate.glow.destroy();
        gate.glyph.destroy();
      }
    }
  }

  // ---- input & world flow -------------------------------------------------

  private flap(): void {
    const state = this.cfg.engine.getState();
    if (state.status === "ready") {
      this.cfg.engine.start();
    }
    if (this.cfg.engine.getState().status !== "running") return;

    (this.hero.body as Phaser.Physics.Arcade.Body).setVelocityY(FLAP_VELOCITY);
    questSfx.jump(true);
    this.setPose("jump", 190);

    if (!this.cfg.reducedMotion) {
      // Classic Mario/Flappy squash-and-stretch + pixel jump puff!
      this.hero.setScale(HERO_SCALE * 0.9, HERO_SCALE * 1.12);
      this.tweens.add({
        targets: this.hero,
        scaleX: HERO_SCALE,
        scaleY: HERO_SCALE,
        duration: 160,
        ease: "Back.Out",
      });

      for (let i = 0; i < 3; i += 1) {
        const puff = this.add
          .circle(
            this.hero.x - 14 - i * 6,
            this.hero.y + 18 + (i % 2) * 5,
            5 - i,
            0xe2e8f0,
            0.75
          )
          .setDepth(5.5);
        this.tweens.add({
          targets: puff,
          x: puff.x - 22,
          y: puff.y + 8,
          alpha: 0,
          scale: 0.2,
          duration: 280,
          onComplete: () => puff.destroy(),
        });
      }
    }
  }

  private popMysteryBlock(gate: MysteryBlockGate): void {
    const color = gate.difficulty === "hard" ? 0xfacc15 : 0x38bdf8;
    if (!this.cfg.reducedMotion) {
      for (let i = 0; i < 6; i += 1) {
        const angle = (Math.PI * 2 * i) / 6;
        const spark = this.add
          .circle(gate.block.x, gate.block.y, 4, color, 0.95)
          .setDepth(8);
        this.tweens.add({
          targets: spark,
          x: gate.block.x + Math.cos(angle) * 28,
          y: gate.block.y + Math.sin(angle) * 28,
          alpha: 0,
          duration: 260,
          onComplete: () => spark.destroy(),
        });
      }
    }
    this.tweens.add({
      targets: [gate.block, gate.glow, gate.glyph],
      y: gate.block.y - 22,
      scaleX: 1.25,
      scaleY: 1.25,
      alpha: 0,
      duration: 240,
      ease: "Back.Out",
      onComplete: () => {
        gate.block.destroy();
        gate.glow.destroy();
        gate.glyph.destroy();
      },
    });
  }

  private onObstacleTouched(): void {
    if (this.cfg.engine.getState().status !== "running") return;
    if (this.time.now < this.invulnerableUntil) return;
    this.invulnerableUntil = this.time.now + 1350;
    this.cfg.engine.hitObstacle();
  }

  private spawnNext(): void {
    this.spawnIndex += 1;
    // Alternate crisp Mario Warp Pipes and floating ? / ★ Question Blocks!
    if (this.spawnIndex % 2 === 0) {
      this.spawnMysteryQuestionBlock();
    } else {
      this.spawnMarioWarpPipes();
    }
  }

  private spawnMarioWarpPipes(): void {
    const minY = 112;
    const maxY = GROUND_Y - 112;
    const gapY = Phaser.Math.Clamp(
      this.lastGapY + Phaser.Math.Between(-95, 95),
      minY,
      maxY
    );
    this.lastGapY = gapY;

    const topH = Math.max(36, gapY - GAP / 2);
    const bottomY = gapY + GAP / 2;
    const bottomH = Math.max(36, GROUND_Y - bottomY);
    const x = RUN_WIDTH + 64;

    // Top Pipe Shaft + Flared Rim Cap
    const topShaft = this.add
      .tileSprite(x, 0, PIPE_W, Math.max(12, topH - PIPE_CAP_H), "qr-pipe-shaft")
      .setOrigin(0, 0)
      .setDepth(3);
    const topCap = this.add
      .image(x - (PIPE_CAP_W - PIPE_W) / 2, topH - PIPE_CAP_H, "qr-pipe-cap")
      .setOrigin(0, 0)
      .setDepth(3.1);

    // Bottom Pipe Flared Rim Cap + Shaft
    const bottomCap = this.add
      .image(x - (PIPE_CAP_W - PIPE_W) / 2, bottomY, "qr-pipe-cap")
      .setOrigin(0, 0)
      .setDepth(3.1);
    const bottomShaft = this.add
      .tileSprite(
        x,
        bottomY + PIPE_CAP_H,
        PIPE_W,
        Math.max(12, bottomH - PIPE_CAP_H),
        "qr-pipe-shaft"
      )
      .setOrigin(0, 0)
      .setDepth(3);

    for (const part of [topShaft, topCap, bottomCap, bottomShaft]) {
      this.obstacles.add(part);
      const body = part.body as Phaser.Physics.Arcade.Body;
      body.setAllowGravity(false);
      body.setImmovable(true);
      body.setVelocityX(-this.speed);
    }
  }

  private spawnMysteryQuestionBlock(): void {
    // Every 3rd question block is a golden ★ Special Move Hard Block!
    const difficulty: "easy" | "hard" =
      this.gateCount % 3 === 2 ? "hard" : "easy";
    this.gateCount += 1;

    const targetY = Phaser.Math.Clamp(
      this.lastGapY + Phaser.Math.Between(-45, 45),
      105,
      GROUND_Y - 105
    );
    const x = RUN_WIDTH + 64;

    const glow = this.add
      .circle(
        x,
        targetY,
        36,
        difficulty === "hard" ? 0xfacc15 : 0x38bdf8,
        0.24
      )
      .setDepth(2.2);

    const block = this.physics.add
      .image(
        x,
        targetY,
        difficulty === "hard" ? "qr-block-hard" : "qr-block-easy"
      )
      .setDepth(2.5);
    const body = block.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setVelocityX(-this.speed);

    const glyph = this.add
      .text(x, targetY, difficulty === "hard" ? "★" : "?", {
        fontFamily: "system-ui, sans-serif",
        fontSize: difficulty === "hard" ? "26px" : "28px",
        fontStyle: "bold",
        color: difficulty === "hard" ? "#7c2d12" : "#0f172a",
      })
      .setOrigin(0.5)
      .setDepth(2.8);

    this.gates.push({
      block,
      glow,
      glyph,
      baseY: targetY,
      phase: this.gateCount * 1.3,
      difficulty,
      triggered: false,
    });
  }

  // ---- engine reactions ---------------------------------------------------

  private syncBossBar(state: RunState): void {
    const pct = Phaser.Math.Clamp(
      state.bossHp / Math.max(1, state.bossMaxHp),
      0,
      1
    );
    this.bossHpLabel.setText(`${this.cfg.boss.name} · ${state.bossHp} XP`);
    this.tweens.add({
      targets: this.bossHpFill,
      width: 128 * pct,
      duration: 280,
      ease: "Cubic.Out",
    });
  }

  private onState(state: RunState): void {
    const wasQuestion = this.prevStatus === "question";
    this.prevStatus = state.status;

    if (state.resetSeq !== this.lastResetSeq) {
      this.lastResetSeq = state.resetSeq;
      this.lastEventSeq = 0;
      this.resetWorld(state);
      return;
    }

    this.syncBossBar(state);

    const body = this.hero.body as Phaser.Physics.Arcade.Body;

    if (state.status === "running" && !body.allowGravity) {
      this.stopHover();
      body.setAllowGravity(true);
      body.setGravityY(HERO_GRAVITY);
    }

    if (state.status === "question") {
      this.physics.world.pause();
      if (!wasQuestion) {
        this.bossCtl?.playReaction("taunt");
      }
    } else if (state.status === "running") {
      this.physics.world.resume();
      if (wasQuestion) {
        // Gentle post-answer lift + 950ms grace shield so answering never drops hero into a pipe!
        body.setVelocityY(-215);
        this.invulnerableUntil = Math.max(
          this.invulnerableUntil,
          this.time.now + 950
        );
      }
    } else if (state.status === "won" || state.status === "lost") {
      this.physics.world.pause();
    }

    const evt = state.lastEvent;
    if (evt && evt.seq !== this.lastEventSeq) {
      this.lastEventSeq = evt.seq;
      this.playEvent(evt, state);
    }
  }

  private playEvent(evt: RunEvent, state: RunState): void {
    const isHealerClass = this.cfg.character.slug === "healer";
    switch (evt.type) {
      case "strike":
        questSfx.attackLaunch(false);
        this.setPose("attack", 420);
        this.playHeroSkillAnimation(false);
        if (evt.healed || isHealerClass) {
          this.spawnHeroHealAura(evt.healed ?? 0);
        }
        this.fireProjectile(evt, false);
        break;
      case "special":
        questSfx.attackLaunch(true);
        this.setPose("attack", 780);
        this.playHeroSkillAnimation(true);
        if (evt.healed || isHealerClass) {
          this.spawnHeroHealAura(evt.healed ?? 0);
        }
        this.fireSpecial(evt);
        break;
      case "miss":
        questSfx.wrongCounter();
        this.launchBossCounterAttack(state);
        break;
      case "obstacle":
        if (state.status === "lost") {
          questSfx.gameOver();
        } else {
          questSfx.heroHurt();
        }
        this.setPose("hurt", 600);
        this.flashHero(0xf87171);
        this.blinkHero();
        if (!this.cfg.reducedMotion) this.cameras.main.shake(180, 0.008);
        this.floatText(this.hero.x, this.hero.y - 52, "-1 ♥", "#fca5a5", 22);
        break;
    }

    if (state.status === "lost" && evt.type === "obstacle") {
      this.setPose("hurt", 0);
      this.floatText(RUN_WIDTH / 2, 128, "Out of hearts!", "#fecaca", 30);
    }
  }

  private spawnHeroHealAura(healedHearts: number): void {
    questSfx.heal();
    if (!this.cfg.reducedMotion) {
      const aura = this.add
        .circle(this.hero.x, this.hero.y, 18, 0x34d399, 0.22)
        .setStrokeStyle(3.5, 0x6ee7b7, 0.95)
        .setDepth(8.8);
      this.tweens.add({
        targets: aura,
        scale: 2.7,
        alpha: 0,
        duration: 460,
        ease: "Sine.Out",
        onComplete: () => aura.destroy(),
      });

      for (let i = 0; i < 6; i += 1) {
        const star = this.add
          .text(
            this.hero.x + Phaser.Math.Between(-24, 24),
            this.hero.y + Phaser.Math.Between(-8, 16),
            "✦",
            {
              fontFamily: "system-ui, sans-serif",
              fontSize: "16px",
              fontStyle: "bold",
              color: i % 2 === 0 ? "#6ee7b7" : "#fef08a",
            }
          )
          .setOrigin(0.5)
          .setDepth(9);
        this.tweens.add({
          targets: star,
          y: star.y - 36,
          alpha: 0,
          duration: 560,
          delay: i * 45,
          ease: "Sine.Out",
          onComplete: () => star.destroy(),
        });
      }
    }

    if (healedHearts > 0) {
      this.floatText(
        this.hero.x,
        this.hero.y - 52,
        `+${healedHearts} ♥ HEALED!`,
        "#6ee7b7",
        20
      );
    }
  }

  private launchBossCounterAttack(state: RunState): void {
    const bossColor = hexToInt(this.cfg.boss.effectColorHex);
    this.bossCtl?.playState("attack", {
      force: true,
      onComplete: () => {
        if (this.cfg.engine.getState().status !== "won") {
          this.bossCtl?.playState("idle", { force: true });
        }
      },
    });

    const startX = this.boss.x - 38;
    const startY = this.boss.y - this.boss.displayHeight * 0.48;
    if (!this.cfg.reducedMotion) {
      const castRing = this.add
        .circle(startX, startY, 16, bossColor, 0.16)
        .setStrokeStyle(3.5, bossColor, 0.95)
        .setDepth(8.4);
      this.tweens.add({
        targets: castRing,
        scale: 3.1,
        alpha: 0,
        duration: 360,
        ease: "Cubic.Out",
        onComplete: () => castRing.destroy(),
      });
    }

    const bossFxKey = `effect-boss-${this.cfg.boss.slug}`;
    const glow = this.add.circle(startX, startY, 22, bossColor, 0.4).setDepth(8.5);
    const core: Phaser.GameObjects.Sprite | Phaser.GameObjects.Arc = this.textures.exists(bossFxKey)
      ? this.add.sprite(startX, startY, bossFxKey).setScale(0.45).setDepth(8.7)
      : this.add
          .circle(startX, startY, 12, 0xfef08a, 1)
          .setStrokeStyle(3, bossColor, 1)
          .setDepth(8.7);

    this.tweens.add({
      targets: [core, glow],
      x: this.hero.x,
      y: this.hero.y,
      angle: 360,
      duration: 340,
      ease: "Quad.In",
      onComplete: () => {
        core.destroy();
        glow.destroy();
        if (state.status === "lost") {
          questSfx.gameOver();
          this.setPose("hurt", 0);
          this.floatText(RUN_WIDTH / 2, 128, "Out of hearts!", "#fecaca", 30);
        } else {
          questSfx.heroHurt();
          this.setPose("hurt", 600);
          this.blinkHero();
        }
        this.flashHero(0xf87171);
        if (!this.cfg.reducedMotion) {
          this.cameras.main.flash(180, 255, 55, 65);
          this.cameras.main.shake(220, 0.011);
        }
        this.floatText(this.hero.x, this.hero.y - 52, "OUCH! -1 ♥", "#fca5a5", 22);
      },
    });
  }

  private playHeroSkillAnimation(big: boolean): void {
    if (this.cfg.reducedMotion) return;

    const color = hexToInt(this.cfg.character.attackStyle.effectColorHex);
    const slug = this.cfg.character.slug;
    const isMelee = !this.cfg.character.attackStyle.projectile || slug === "swordsman";

    // Phase 1: Wind-up anticipation -> Phase 2: Explosive lunge & swing -> Phase 3: Recovery
    this.tweens.add({
      targets: this.hero,
      x: HERO_X - 10,
      angle: isMelee ? -12 : -6,
      scaleX: HERO_SCALE * 0.92,
      scaleY: HERO_SCALE * 1.07,
      duration: 75,
      ease: "Quad.Out",
      onComplete: () => {
        if (!this.hero.active) return;
        this.tweens.add({
          targets: this.hero,
          x: HERO_X + (big ? 42 : 28),
          scaleX: HERO_SCALE * (big ? 1.18 : 1.12),
          scaleY: HERO_SCALE * 0.91,
          angle: isMelee ? 17 : 8,
          duration: 130,
          ease: "Back.Out",
          onComplete: () => {
            if (!this.hero.active) return;
            this.tweens.add({
              targets: this.hero,
              x: HERO_X,
              angle: 0,
              scaleX: HERO_SCALE,
              scaleY: HERO_SCALE,
              duration: 140,
              ease: "Sine.InOut",
              onComplete: () => {
                if (this.hero.active) {
                  this.hero.x = HERO_X;
                  this.hero.setScale(HERO_SCALE);
                  this.hero.setAngle(0);
                }
              },
            });
          },
        });
      },
    });

    const fxX = this.hero.x + 28;
    const fxY = this.hero.y - 4;

    if (isMelee) {
      // Sweeping crescent slash arc
      const slash = this.add.graphics().setPosition(fxX, fxY).setDepth(8.8);
      slash.lineStyle(big ? 10 : 7, 0xffffff, 0.96);
      slash.beginPath();
      slash.arc(0, 0, big ? 48 : 38, -Math.PI * 0.48, Math.PI * 0.44, false);
      slash.strokePath();
      slash.lineStyle(big ? 16 : 12, color, 0.58);
      slash.beginPath();
      slash.arc(0, 0, big ? 48 : 38, -Math.PI * 0.48, Math.PI * 0.44, false);
      slash.strokePath();

      slash.setAngle(-55).setScale(0.65);
      this.tweens.add({
        targets: slash,
        angle: 45,
        scaleX: 1.32,
        scaleY: 1.32,
        alpha: 0,
        duration: 280,
        ease: "Cubic.Out",
        onComplete: () => slash.destroy(),
      });

      // Visible gleaming crystal sword blade swinging through the arc
      const blade = this.add.graphics().setPosition(fxX - 8, fxY + 6).setDepth(8.9);
      blade.fillStyle(0xfacc15, 1);
      blade.fillRect(-3, -6, 6, 12);
      blade.fillStyle(0x92400e, 1);
      blade.fillRect(-10, -2, 8, 4);
      blade.fillStyle(0xe0f2fe, 1);
      blade.fillTriangle(3, -5, big ? 56 : 46, 0, 3, 5);
      blade.lineStyle(2, color, 0.95);
      blade.strokeTriangle(3, -5, big ? 56 : 46, 0, 3, 5);
      blade.setAngle(-76);
      this.tweens.add({
        targets: blade,
        angle: 56,
        alpha: 0,
        duration: 240,
        ease: "Cubic.Out",
        onComplete: () => blade.destroy(),
      });

      // Spark burst
      for (let i = 0; i < 6; i += 1) {
        const sparkAngle = -0.7 + i * 0.28;
        const spark = this.add
          .circle(fxX + 18, fxY, big ? 4.5 : 3.5, i % 2 === 0 ? 0xffffff : color, 0.95)
          .setDepth(9);
        this.tweens.add({
          targets: spark,
          x: fxX + 46 + i * 7,
          y: fxY + Math.sin(sparkAngle) * 36,
          alpha: 0,
          scale: 0.2,
          duration: 240 + i * 25,
          ease: "Quad.Out",
          onComplete: () => spark.destroy(),
        });
      }
      return;
    }

    // Class-specific lively motion & skill effects for EVERY character
    if (slug === "archer") {
      // Rapid triple-arrow fan volley + wind spiral
      for (let i = -1; i <= 1; i += 1) {
        const arrow = this.add.graphics().setPosition(fxX, fxY + i * 10).setDepth(8.9);
        arrow.lineStyle(3.5, 0x4ade80, 1);
        arrow.lineBetween(-14, 0, 18, 0);
        arrow.fillStyle(0xbbf7d0, 1);
        arrow.fillTriangle(18, -5, 28, 0, 18, 5);
        arrow.setAngle(i * 12);
        this.tweens.add({
          targets: arrow,
          x: fxX + (big ? 150 : 110),
          y: fxY + i * 26,
          alpha: 0,
          duration: 260,
          ease: "Cubic.Out",
          onComplete: () => arrow.destroy(),
        });
      }
    } else if (slug === "mage") {
      // Spinning arcane rune ring + rising starlight orbs
      const rune = this.add
        .circle(fxX, fxY, big ? 34 : 24, color, 0.18)
        .setStrokeStyle(3, 0xe9d5ff, 0.95)
        .setDepth(8.8);
      this.tweens.add({
        targets: rune,
        scale: big ? 2.4 : 1.9,
        angle: 180,
        alpha: 0,
        duration: 340,
        ease: "Cubic.Out",
        onComplete: () => rune.destroy(),
      });
      for (let i = 0; i < 6; i += 1) {
        const orb = this.add
          .circle(fxX, fxY, 4.5, i % 2 === 0 ? 0xfef08a : color, 0.95)
          .setDepth(8.9);
        const a = (Math.PI * 2 * i) / 6;
        this.tweens.add({
          targets: orb,
          x: fxX + Math.cos(a) * 48,
          y: fxY + Math.sin(a) * 48,
          alpha: 0,
          scale: 0.2,
          duration: 300,
          onComplete: () => orb.destroy(),
        });
      }
    } else if (slug === "carl-manahan") {
      // Twin AI Drones + cyan laser bolts
      for (const dy of [-24, 20]) {
        const drone = this.add
          .circle(this.hero.x + 12, this.hero.y + dy, 7, 0x0f172a, 1)
          .setStrokeStyle(2.5, 0x38bdf8, 1)
          .setDepth(8.9);
        const laser = this.add
          .rectangle(this.hero.x + 22, this.hero.y + dy, 78, 4, 0x7dd3fc, 0.95)
          .setOrigin(0, 0.5)
          .setDepth(8.8);
        this.tweens.add({
          targets: drone,
          y: drone.y - 10,
          alpha: 0,
          duration: 320,
          onComplete: () => drone.destroy(),
        });
        this.tweens.add({
          targets: laser,
          x: laser.x + 110,
          scaleX: 1.5,
          alpha: 0,
          duration: 240,
          ease: "Cubic.Out",
          onComplete: () => laser.destroy(),
        });
      }
    } else if (slug === "healer") {
      // Golden sanctuary light pillar + rising motes
      const pillar = this.add
        .rectangle(this.hero.x, this.hero.y - 12, big ? 48 : 34, 92, 0xfef08a, 0.35)
        .setDepth(8.8);
      this.tweens.add({
        targets: pillar,
        scaleX: 1.6,
        scaleY: 1.25,
        alpha: 0,
        duration: 340,
        onComplete: () => pillar.destroy(),
      });
    } else {
      // Scholar & fallback: Concentric knowledge shockwave rings
      for (let r = 0; r < 2; r += 1) {
        const ring = this.add
          .circle(fxX, fxY, 16, color, 0.14)
          .setStrokeStyle(3, r === 0 ? color : 0xbae6fd, 0.95)
          .setDepth(8.8);
        this.tweens.add({
          targets: ring,
          scale: (big ? 2.8 : 2.1) + r * 0.5,
          alpha: 0,
          delay: r * 70,
          duration: 300,
          ease: "Cubic.Out",
          onComplete: () => ring.destroy(),
        });
      }
    }
  }

  private fireProjectile(evt: RunEvent, big: boolean): void {
    const fxKey = `effect-char-${this.cfg.character.slug}`;
    const color = hexToInt(this.cfg.character.attackStyle.effectColorHex);
    const startX = this.hero.x + 34;
    const startY = this.hero.y;
    const targetX = this.boss.x - 28;
    const targetY = this.boss.y - this.boss.displayHeight * 0.48;

    const trailGlow = this.add
      .circle(startX, startY, big ? 22 : 14, color, 0.36)
      .setDepth(7.8);
    const proj: Phaser.GameObjects.Sprite | Phaser.GameObjects.Arc =
      this.textures.exists(fxKey)
        ? this.add.sprite(startX, startY, fxKey).setScale(big ? 0.72 : 0.46)
        : this.add.circle(startX, startY, big ? 16 : 10, color, 0.95);
    proj.setDepth(8);

    this.tweens.add({
      targets: [proj, trailGlow],
      x: targetX,
      y: targetY,
      angle: this.cfg.character.attackStyle.projectile ? 360 : 540,
      duration: 340,
      ease: "Cubic.Out",
      onComplete: () => {
        proj.destroy();
        trailGlow.destroy();
        this.onImpact(evt);
      },
    });
  }

  private fireSpecial(evt: RunEvent): void {
    const color = hexToInt(this.cfg.character.attackStyle.effectColorHex);
    if (!this.cfg.reducedMotion) {
      this.cameras.main.flash(220, 255, 248, 200);
    }

    // Expanding aura ring around the Hero unleashing Special Move
    const heroRing = this.add
      .circle(this.hero.x, this.hero.y, 18, color, 0)
      .setStrokeStyle(4, 0xfde68a, 1)
      .setDepth(8.5);
    this.tweens.add({
      targets: heroRing,
      scale: 3.4,
      alpha: 0,
      duration: 420,
      ease: "Cubic.Out",
      onComplete: () => heroRing.destroy(),
    });

    const banner = this.add
      .text(RUN_WIDTH / 2, 92, `★ ${evt.message.toUpperCase()} ★`, {
        fontFamily: "system-ui, sans-serif",
        fontSize: "34px",
        fontStyle: "bold",
        color: "#fde68a",
        stroke: "#7c2d12",
        strokeThickness: 7,
      })
      .setOrigin(0.5)
      .setDepth(12)
      .setScale(0.4)
      .setAlpha(0);

    this.tweens.add({
      targets: banner,
      scale: 1,
      alpha: 1,
      duration: 210,
      ease: "Back.Out",
      onComplete: () => {
        this.tweens.add({
          targets: banner,
          alpha: 0,
          y: 66,
          delay: 680,
          duration: 360,
          onComplete: () => banner.destroy(),
        });
      },
    });

    // Multi-layered Super Beam + Golden Core
    const outerBeam = this.add
      .rectangle(this.hero.x + 28, this.hero.y, RUN_WIDTH, 42, color, 0.85)
      .setOrigin(0, 0.5)
      .setDepth(7)
      .setScale(0, 1);
    const innerCore = this.add
      .rectangle(this.hero.x + 28, this.hero.y, RUN_WIDTH, 16, 0xfef9c3, 0.96)
      .setOrigin(0, 0.5)
      .setDepth(7.2)
      .setScale(0, 1);

    this.tweens.add({
      targets: [outerBeam, innerCore],
      scaleX: 1,
      duration: 240,
      ease: "Cubic.Out",
      onComplete: () => {
        this.onImpact(evt, true);
        this.tweens.add({
          targets: [outerBeam, innerCore],
          alpha: 0,
          scaleY: 0.15,
          duration: 320,
          onComplete: () => {
            outerBeam.destroy();
            innerCore.destroy();
          },
        });
      },
    });
    this.fireProjectile(evt, true);
  }

  private onImpact(evt: RunEvent, fromBeam = false): void {
    if (evt.type === "special" && !fromBeam) return;

    const x = this.boss.x - 18;
    const y = this.boss.y - this.boss.displayHeight * 0.48;
    const color = hexToInt(this.cfg.character.attackStyle.effectColorHex);
    const count = evt.type === "special" ? 16 : 9;

    const isSpecial = evt.type === "special";
    if (!this.cfg.reducedMotion) {
      const slashX = this.add.graphics().setDepth(9.5);
      const arm = isSpecial ? 42 : 28;
      slashX.lineStyle(isSpecial ? 7 : 5, 0xffffff, 1);
      slashX.lineBetween(x - arm, y - arm, x + arm, y + arm);
      slashX.lineBetween(x + arm, y - arm, x - arm, y + arm);
      slashX.lineStyle(isSpecial ? 12 : 8, isSpecial ? 0xfde047 : color, 0.65);
      slashX.lineBetween(x - arm, y - arm, x + arm, y + arm);
      slashX.lineBetween(x + arm, y - arm, x - arm, y + arm);
      this.tweens.add({
        targets: slashX,
        scaleX: 1.35,
        scaleY: 1.35,
        alpha: 0,
        duration: 280,
        ease: "Quad.Out",
        onComplete: () => slashX.destroy(),
      });

      const shock = this.add
        .circle(x, y, 16, 0xffffff, 0)
        .setStrokeStyle(3.5, isSpecial ? 0xfde68a : color, 0.95)
        .setDepth(9);
      this.tweens.add({
        targets: shock,
        scale: isSpecial ? 4.4 : 2.6,
        alpha: 0,
        duration: 360,
        onComplete: () => shock.destroy(),
      });

      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count;
        const dot = this.add.circle(x, y, 5, color, 0.95).setDepth(9);
        this.tweens.add({
          targets: dot,
          x: x + Math.cos(angle) * (34 + (i % 3) * 16),
          y: y + Math.sin(angle) * (34 + (i % 3) * 16),
          alpha: 0,
          duration: 380,
          onComplete: () => dot.destroy(),
        });
      }
      if (isSpecial) this.cameras.main.shake(320, 0.014);
      else this.cameras.main.shake(170, 0.008);
    }

    const state = this.cfg.engine.getState();
    if (state.status === "won") {
      questSfx.bossDefeat();
      this.bossCtl?.playState("defeat", { force: true });
      this.setPose("victory", 0);
      this.floatText(RUN_WIDTH / 2, 128, "★ Kalaban Defeated! ★", "#fde68a", 32);
    } else {
      questSfx.hitVillain(isSpecial);
      this.bossCtl?.playState("hurt", {
        force: true,
        onComplete: () => this.bossCtl?.playState("idle", { force: true }),
      });
    }

    this.floatText(
      x,
      y - 48,
      isSpecial ? `SUPER HIT! -${evt.damage} XP ★` : `HIT! -${evt.damage} XP`,
      isSpecial ? "#fde68a" : "#ffffff",
      isSpecial ? 28 : 22
    );
  }

  // ---- visuals ------------------------------------------------------------

  private setPose(pose: HeroPose, revertMs: number): void {
    const key = `${this.cfg.character.slug}-${pose}`;
    if (!this.textures.exists(key)) return;
    this.poseToken += 1;
    const token = this.poseToken;
    this.hero.setTexture(key);
    if (revertMs > 0) {
      this.time.delayedCall(revertMs, () => {
        const status = this.cfg.engine.getState().status;
        if (
          token === this.poseToken &&
          (status === "running" || status === "ready" || status === "question")
        ) {
          this.hero.setTexture(`${this.cfg.character.slug}-idle`);
        }
      });
    }
  }

  private flashHero(tint: number): void {
    this.hero.setTint(tint);
    this.time.delayedCall(220, () => this.hero.clearTint());
  }

  private blinkHero(): void {
    if (this.cfg.reducedMotion) return;
    this.tweens.add({
      targets: this.hero,
      alpha: 0.35,
      duration: 110,
      yoyo: true,
      repeat: 5,
      onComplete: () => this.hero.setAlpha(1),
    });
  }

  private floatText(
    x: number,
    y: number,
    text: string,
    color: string,
    size: number
  ): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: "system-ui, sans-serif",
        fontSize: `${size}px`,
        fontStyle: "bold",
        color,
        stroke: "#0f172a",
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(13);
    this.tweens.add({
      targets: label,
      y: y - 34,
      alpha: 0,
      duration: 1050,
      ease: "Sine.Out",
      onComplete: () => label.destroy(),
    });
  }

  private startHover(): void {
    this.stopHover();
    this.hero.setPosition(HERO_X, RUN_HEIGHT / 2 - 18);
    this.hoverTween = this.tweens.add({
      targets: this.hero,
      y: RUN_HEIGHT / 2 - 28,
      duration: 680,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });
  }

  private stopHover(): void {
    this.hoverTween?.stop();
    this.hoverTween = null;
  }

  private resetWorld(state: RunState): void {
    this.obstacles.clear(true, true);
    for (const gate of this.gates) {
      gate.block.destroy();
      gate.glow.destroy();
      gate.glyph.destroy();
    }
    this.gates = [];
    this.spawnTimer = 950;
    this.spawnIndex = 0;
    this.gateCount = 0;
    this.lastGapY = RUN_HEIGHT / 2 - 36;
    this.invulnerableUntil = 0;
    this.poseToken += 1;

    this.tweens.killTweensOf([this.hero, this.boss]);
    this.physics.world.resume();

    const body = this.hero.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(0, 0);
    body.setAllowGravity(false);
    this.hero.setAngle(0).setAlpha(1).clearTint().setScale(HERO_SCALE);
    this.hero.setTexture(`${this.cfg.character.slug}-idle`);

    questSfx.resetScene();
    this.boss
      .setVisible(true)
      .setAngle(0)
      .setAlpha(1)
      .clearTint()
      .setScale(0.76);
    this.boss.setPosition(RUN_WIDTH - 96, GROUND_Y - 16);
    this.boss.setTexture(`${this.cfg.boss.slug}-idle`);
    this.bossCtl?.playState("idle", { force: true });

    this.syncBossBar(state);
    this.startHover();
  }

  private makeTextures(): void {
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

    const wrap = (cx: number, fn: (x: number) => void) => {
      fn(cx);
      fn(cx - RUN_WIDTH);
      fn(cx + RUN_WIDTH);
    };

    make("qr-clouds", RUN_WIDTH, RUN_HEIGHT, (g) => {
      g.fillStyle(0xffffff, 0.22);
      for (const [x, y, w] of [
        [110, 68, 130],
        [360, 118, 165],
        [620, 58, 140],
      ] as const) {
        wrap(x, (cx) => {
          g.fillEllipse(cx, y, w, 32);
          g.fillEllipse(cx + 24, y - 13, w * 0.58, 28);
        });
      }
    });

    make("qr-far", RUN_WIDTH, RUN_HEIGHT, (g) => {
      g.fillStyle(0x2b4c72, 1);
      for (const x of [90, 300, 520, 720]) {
        wrap(x, (cx) => {
          g.fillTriangle(
            cx - 130,
            GROUND_Y + 10,
            cx,
            GROUND_Y - 185,
            cx + 130,
            GROUND_Y + 10
          );
        });
      }
    });

    // Classic Mario rounded green hills & bushes
    make("qr-near", RUN_WIDTH, RUN_HEIGHT, (g) => {
      g.fillStyle(0x1e5c4e, 1);
      for (const x of [70, 290, 510, 720]) {
        wrap(x, (cx) => {
          g.fillEllipse(cx, GROUND_Y + 10, 230, 120);
        });
      }
      g.fillStyle(0x16a34a, 0.55);
      for (const x of [170, 410, 640]) {
        wrap(x, (cx) => {
          g.fillEllipse(cx, GROUND_Y - 4, 68, 26);
        });
      }
    });

    // Brick-and-turf Mario platform ground
    make("qr-ground", 64, GROUND_H, (g) => {
      g.fillStyle(0x9a3412, 1);
      g.fillRect(0, 12, 64, GROUND_H - 12);
      g.fillStyle(0xc2410c, 1);
      g.fillRect(2, 14, 28, 18);
      g.fillRect(34, 14, 28, 18);
      g.fillRect(16, 36, 30, 18);
      g.fillStyle(0x22c55e, 1);
      g.fillRect(0, 0, 64, 10);
      g.fillStyle(0x15803d, 1);
      g.fillRect(0, 10, 64, 4);
    });

    // Classic Green Warp Pipe Shaft & Flared Rim Cap
    make("qr-pipe-shaft", PIPE_W, 32, (g) => {
      g.fillStyle(0x15803d, 1);
      g.fillRect(0, 0, PIPE_W, 32);
      g.fillStyle(0x4ade80, 1);
      g.fillRect(8, 0, 10, 32);
      g.fillStyle(0x22c55e, 1);
      g.fillRect(20, 0, 14, 32);
      g.fillStyle(0x14532d, 1);
      g.fillRect(PIPE_W - 10, 0, 10, 32);
      g.lineStyle(2, 0x052e16, 1);
      g.strokeRect(1, 0, PIPE_W - 2, 32);
    });

    make("qr-pipe-cap", PIPE_CAP_W, PIPE_CAP_H, (g) => {
      g.fillStyle(0x15803d, 1);
      g.fillRect(0, 0, PIPE_CAP_W, PIPE_CAP_H);
      g.fillStyle(0x4ade80, 1);
      g.fillRect(8, 2, 12, PIPE_CAP_H - 4);
      g.fillStyle(0x22c55e, 1);
      g.fillRect(22, 2, 18, PIPE_CAP_H - 4);
      g.fillStyle(0x14532d, 1);
      g.fillRect(PIPE_CAP_W - 12, 2, 10, PIPE_CAP_H - 4);
      g.lineStyle(2, 0x052e16, 1);
      g.strokeRect(1, 1, PIPE_CAP_W - 2, PIPE_CAP_H - 2);
    });

    // Floating Mario Question Block (? Easy) & Super Star Block (★ Hard Special)
    make("qr-block-easy", 48, 48, (g) => {
      g.fillStyle(0x0284c7, 1);
      g.fillRoundedRect(0, 0, 48, 48, 8);
      g.fillStyle(0x7dd3fc, 1);
      g.fillRoundedRect(4, 4, 40, 40, 6);
      g.lineStyle(3, 0x0c4a6e, 1);
      g.strokeRoundedRect(1.5, 1.5, 45, 45, 8);
      g.fillStyle(0x0c4a6e, 1);
      for (const [rx, ry] of [
        [7, 7],
        [41, 7],
        [7, 41],
        [41, 41],
      ] as const) {
        g.fillCircle(rx, ry, 2);
      }
    });

    make("qr-block-hard", 52, 52, (g) => {
      g.fillStyle(0xd97706, 1);
      g.fillRoundedRect(0, 0, 52, 52, 8);
      g.fillStyle(0xfde047, 1);
      g.fillRoundedRect(4, 4, 44, 44, 6);
      g.lineStyle(3, 0x78350f, 1);
      g.strokeRoundedRect(1.5, 1.5, 49, 49, 8);
      g.fillStyle(0x78350f, 1);
      for (const [rx, ry] of [
        [8, 8],
        [44, 8],
        [8, 44],
        [44, 44],
      ] as const) {
        g.fillCircle(rx, ry, 2.2);
      }
    });

    make("qr-boss-dais", 148, 22, (g) => {
      g.fillStyle(0x334155, 1);
      g.fillRoundedRect(0, 0, 148, 22, 6);
      g.fillStyle(0x64748b, 1);
      g.fillRoundedRect(4, 2, 140, 7, 4);
      g.lineStyle(2, 0x0f172a, 1);
      g.strokeRoundedRect(1, 1, 146, 20, 6);
    });
  }

  private applyPixelFiltering(): void {
    const keys: string[] = [];
    for (const pose of ["idle", "jump", "attack", "hurt", "victory"]) {
      keys.push(`${this.cfg.character.slug}-${pose}`);
    }
    for (const pose of ["idle", "attack", "hurt", "defeat"]) {
      keys.push(`${this.cfg.boss.slug}-${pose}`);
    }
    for (const key of keys) {
      const tex = this.textures.get(key);
      if (tex && typeof tex.setFilter === "function") {
        tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }
  }

  private cleanup(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.bossCtl?.destroy();
    this.bossCtl = null;
    this.stopHover();
  }
}
