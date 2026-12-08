import * as Phaser from "phaser";
import type { PlayableCharacterDefinition } from "@/modules/characters/registry";
import type { BossCharacterDefinition } from "@/modules/bosses/registry";
import { BossAnimationController } from "../animations/BossAnimationController";
import { CharacterAnimationController } from "../animations/CharacterAnimationController";
import { questSfx } from "../audio/sound-effects";
import { BattleEffectsController } from "../effects/BattleEffectsController";

export interface BossBattleSceneConfig {
  character: PlayableCharacterDefinition;
  boss: BossCharacterDefinition;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  studentHp: number;
  studentMaxHp: number;
  reducedMotion: boolean;
  onReady?: () => void;
}

export class BossBattleScene extends Phaser.Scene {
  private readonly cfg: BossBattleSceneConfig;
  private characterController: CharacterAnimationController | null = null;
  private bossController: BossAnimationController | null = null;
  private effectsController: BattleEffectsController | null = null;
  private studentSprite: Phaser.GameObjects.Sprite | null = null;
  private bossSprite: Phaser.GameObjects.Sprite | null = null;

  constructor(config: BossBattleSceneConfig) {
    super({ key: "BossBattleScene" });
    this.cfg = config;
  }

  public preload(): void {
    const { character, boss } = this.cfg;

    // Lazy-load ONLY the active character's pose assets (never all 5 characters)
    const charPoses = ["idle", "attack", "hurt", "victory"] as const;
    for (const pose of charPoses) {
      const key = `${character.slug}-${pose}`;
      if (!this.textures.exists(key)) {
        this.load.image(key, character.poses[pose]);
      }
    }

    // Lazy-load ONLY the single assigned boss's pose assets
    const bossPoses = ["idle", "attack", "hurt", "defeat"] as const;
    for (const pose of bossPoses) {
      const key = `${boss.slug}-${pose}`;
      if (!this.textures.exists(key)) {
        this.load.image(key, boss.poses[pose]);
      }
    }

    const charEffectKey = `effect-char-${character.slug}`;
    if (!this.textures.exists(charEffectKey)) {
      this.load.image(charEffectKey, character.attackStyle.effectTexturePath);
    }

    const bossEffectKey = `effect-boss-${boss.slug}`;
    if (!this.textures.exists(bossEffectKey)) {
      this.load.image(bossEffectKey, boss.effectTexturePath);
    }
  }

  public create(): void {
    const width = this.scale.width;
    const height = this.scale.height;

    this.applyPixelFiltering();
    this.drawArenaBackdrop(width, height);

    const groundY = Math.round(height * 0.84);
    const studentX = Math.round(width * 0.25);
    const bossX = Math.round(width * 0.74);

    // Subtle ground shadows for grounding both characters on the battle stage
    this.add.ellipse(studentX, groundY + 2, 76, 16, 0x0f172a, 0.35).setDepth(1);
    this.add.ellipse(bossX, groundY + 4, 130, 22, 0x0f172a, 0.42).setDepth(1);

    const charIdleKey = `${this.cfg.character.slug}-idle`;
    this.studentSprite = this.add
      .sprite(studentX, groundY, charIdleKey)
      .setOrigin(this.cfg.character.origin.x, this.cfg.character.origin.y)
      .setDepth(5);

    const bossIdleKey = `${this.cfg.boss.slug}-idle`;
    this.bossSprite = this.add
      .sprite(bossX, groundY, bossIdleKey)
      .setOrigin(this.cfg.boss.origin.x, this.cfg.boss.origin.y)
      .setDepth(5);

    this.characterController = new CharacterAnimationController({
      scene: this,
      sprite: this.studentSprite,
      character: this.cfg.character,
      baseScale: 0.92,
      baseX: studentX,
      baseY: groundY,
      facingLeft: false,
      reducedMotion: this.cfg.reducedMotion,
    });

    this.bossController = new BossAnimationController({
      scene: this,
      sprite: this.bossSprite,
      boss: this.cfg.boss,
      baseScale: 0.96,
      baseX: bossX,
      baseY: groundY,
      reducedMotion: this.cfg.reducedMotion,
    });

    this.effectsController = new BattleEffectsController({
      scene: this,
      reducedMotion: this.cfg.reducedMotion,
    });

    this.characterController.playState("idle", { force: true });
    this.bossController.playState("idle", { force: true });

    // Interactive hero & villain: click/tap to trigger lively sword flourish or boss taunt
    this.studentSprite.setInteractive({ useHandCursor: true });
    this.studentSprite.on("pointerdown", () => {
      if (this.characterController?.getState() !== "idle") return;
      questSfx.attackLaunch(false);
      this.characterController?.playFlourish();
    });

    this.bossSprite.setInteractive({ useHandCursor: true });
    this.bossSprite.on("pointerdown", () => {
      if (this.bossController?.getState() !== "idle") return;
      questSfx.wrongCounter();
      this.bossController?.playReaction("taunt");
    });

    // Ambient floating arena motes for a lively battle atmosphere
    if (!this.cfg.reducedMotion) {
      const accent = Number.parseInt(
        this.cfg.boss.effectColorHex.replace("#", ""),
        16
      );
      for (let i = 0; i < 8; i += 1) {
        const moteX = Math.round(width * (0.1 + i * 0.11));
        const moteY = Math.round(height * (0.35 + (i % 3) * 0.16));
        const mote = this.add
          .circle(moteX, moteY, i % 2 === 0 ? 2.5 : 1.8, i % 2 === 0 ? accent : 0xfef08a, 0.45)
          .setDepth(3);
        this.tweens.add({
          targets: mote,
          y: moteY - 28,
          alpha: 0.1,
          duration: 1800 + i * 240,
          yoyo: true,
          repeat: -1,
          ease: "Sine.InOut",
        });
      }
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanup());

    this.cfg.onReady?.();
  }

  public setReducedMotion(enabled: boolean): void {
    this.cfg.reducedMotion = enabled;
    this.characterController?.setReducedMotion(enabled);
    this.bossController?.setReducedMotion(enabled);
    this.effectsController?.setReducedMotion(enabled);
  }

  public playCorrectAnswerEvent(label = "Correct!"): void {
    if (!this.studentSprite || !this.bossSprite) return;

    questSfx.attackLaunch(false);
    if (this.cfg.character.slug === "healer") {
      questSfx.heal();
    }
    this.characterController?.playState("attack", {
      force: true,
      onComplete: () => this.characterController?.playState("idle", { force: true }),
    });

    this.effectsController?.playStrike({
      fromX: this.studentSprite.x + 28,
      fromY: this.studentSprite.y - 54,
      toX: this.bossSprite.x - 24,
      toY: this.bossSprite.y - 76,
      colorHex: this.cfg.character.attackStyle.effectColorHex,
      textureKey: `effect-char-${this.cfg.character.slug}`,
      characterSlug: this.cfg.character.slug,
      label,
    });

    this.time.delayedCall(220, () => {
      questSfx.hitVillain(false);
      if (this.bossSprite) this.playShieldBreak(this.bossSprite.x - 24, this.bossSprite.y - 76);
      if (!this.cfg.reducedMotion) this.cameras.main.shake(170, 0.007);
      this.bossController?.playState("hurt", {
        force: true,
        onComplete: () => this.bossController?.playState("idle", { force: true }),
      });
    });
  }

  private playShieldBreak(x: number, y: number): void {
    if (this.cfg.reducedMotion) return;

    const color = 0x7dd3fc;
    const ring = this.add.circle(x, y, 22).setStrokeStyle(3, color).setDepth(100);
    this.tweens.add({
      targets: ring,
      scale: 1.8,
      alpha: 0,
      duration: 260,
      ease: "Cubic.easeOut",
      onComplete: () => ring.destroy(),
    });

    for (let index = 0; index < 6; index++) {
      const angle = (index * Math.PI) / 3;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const shard = this.add.triangle(
        x + dx * 22, y + dy * 22, 0, 0, 10, 4, 4, 11, color
      ).setRotation(angle).setDepth(101);

      this.tweens.add({
        targets: shard,
        x: shard.x + dx * 34,
        y: shard.y + dy * 34,
        rotation: angle + 1.2,
        alpha: 0,
        duration: 340,
        ease: "Cubic.easeOut",
        onComplete: () => shard.destroy(),
      });
    }
  }

  public playIncorrectAnswerEvent(label = "Shield Hit"): void {
    if (!this.studentSprite || !this.bossSprite) return;

    questSfx.wrongCounter();
    this.bossController?.playState("attack", {
      force: true,
      onComplete: () => this.bossController?.playState("idle", { force: true }),
    });

    this.effectsController?.playStrike({
      fromX: this.bossSprite.x - 36,
      fromY: this.bossSprite.y - 78,
      toX: this.studentSprite.x + 12,
      toY: this.studentSprite.y - 52,
      colorHex: this.cfg.boss.effectColorHex,
      textureKey: `effect-boss-${this.cfg.boss.slug}`,
      label,
    });

    this.time.delayedCall(220, () => {
      questSfx.heroHurt();
      if (!this.cfg.reducedMotion) {
        this.cameras.main.flash(160, 255, 55, 65);
        this.cameras.main.shake(200, 0.01);
      }
      this.characterController?.playState("hurt", {
        force: true,
        onComplete: () => this.characterController?.playState("idle", { force: true }),
      });
    });
  }

  public playCompletionEvent(passed: boolean): void {
    if (!this.studentSprite || !this.bossSprite) return;
    if (passed) {
      questSfx.bossDefeat();
      this.bossController?.playState("defeat", { force: true });
      this.characterController?.playState("victory", { force: true });
      this.effectsController?.playVictoryBurst(
        this.studentSprite.x,
        this.studentSprite.y - 68,
        "#facc15",
        `effect-char-${this.cfg.character.slug}`
      );
    } else {
      questSfx.gameOver();
      this.bossController?.playState("attack", {
        force: true,
        onComplete: () => this.bossController?.playState("idle", { force: true }),
      });
      this.characterController?.playState("hurt", { force: true });
    }
  }

  private applyPixelFiltering(): void {
    const keys = [
      `${this.cfg.character.slug}-idle`,
      `${this.cfg.character.slug}-attack`,
      `${this.cfg.character.slug}-hurt`,
      `${this.cfg.character.slug}-victory`,
      `${this.cfg.boss.slug}-idle`,
      `${this.cfg.boss.slug}-attack`,
      `${this.cfg.boss.slug}-hurt`,
      `${this.cfg.boss.slug}-defeat`,
    ];
    for (const key of keys) {
      const tex = this.textures.get(key);
      if (tex && typeof tex.setFilter === "function") {
        tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }
  }

  private drawArenaBackdrop(width: number, height: number): void {
    const g = this.add.graphics();
    // Layered twilight sky, distant peaks, and ancient ruins give the duel a
    // strong sense of place while keeping all scenery cheap to render.
    const theme = this.cfg.boss.slug;
    const skyTop = theme === "eco-titan" ? 0x142c2a : theme === "grammar-wyrm" ? 0x241c39 : 0x101b35;
    const skyBottom = theme === "eco-titan" ? 0x526e45 : theme === "grammar-wyrm" ? 0x645078 : 0x382f55;
    g.fillGradientStyle(skyTop, skyTop, skyBottom, skyBottom, 1);
    g.fillRect(0, 0, width, height);

    const accent = Number.parseInt(
      this.cfg.boss.effectColorHex.replace("#", ""),
      16
    );

    g.fillStyle(0xf2ba62, 0.78);
    g.fillCircle(width * 0.79, height * 0.22, 23);
    g.fillStyle(0xf6dba0, 0.16);
    g.fillCircle(width * 0.79, height * 0.22, 36);

    const stars = [
      [0.07, 0.18, 2],
      [0.16, 0.3, 1],
      [0.25, 0.13, 2],
      [0.37, 0.24, 1],
      [0.48, 0.11, 2],
      [0.59, 0.28, 1],
      [0.69, 0.12, 2],
      [0.9, 0.18, 1],
      [0.94, 0.35, 2],
      [0.33, 0.38, 1],
      [0.53, 0.4, 2],
      [0.11, 0.41, 1],
    ] as const;
    for (const [x, y, radius] of stars) {
      g.fillStyle(0xffe7bd, 0.55);
      g.fillCircle(width * x, height * y, radius);
    }

    // Mountain silhouettes create a layered horizon behind both fighters.
    g.fillStyle(0x24304a, 1);
    g.fillTriangle(
      -25,
      height * 0.7,
      width * 0.18,
      height * 0.28,
      width * 0.4,
      height * 0.7
    );
    g.fillTriangle(
      width * 0.19,
      height * 0.71,
      width * 0.53,
      height * 0.34,
      width * 0.82,
      height * 0.71
    );
    g.fillTriangle(
      width * 0.59,
      height * 0.7,
      width * 0.86,
      height * 0.3,
      width * 1.1,
      height * 0.7
    );
    g.fillStyle(0x31405a, 0.8);
    g.fillTriangle(
      -25,
      height * 0.74,
      width * 0.24,
      height * 0.43,
      width * 0.48,
      height * 0.74
    );
    g.fillTriangle(
      width * 0.45,
      height * 0.74,
      width * 0.72,
      height * 0.4,
      width * 1.04,
      height * 0.74
    );

    // Broken pillars frame the battle without covering the characters.
    const ruinY = Math.round(height * 0.49);
    g.fillStyle(0x48516a, 0.82);
    g.fillRect(width * 0.055, ruinY, 15, height * 0.29);
    g.fillRect(width * 0.035, ruinY - 8, 55, 10);
    g.fillRect(width * 0.905, ruinY - 8, 53, 10);
    g.fillRect(width * 0.94, ruinY, 15, height * 0.29);
    g.fillStyle(0x68728a, 0.58);
    g.fillRect(width * 0.055, ruinY + 8, 15, 4);
    g.fillRect(width * 0.94, ruinY + 8, 15, 4);

    // Subtle arena horizon glow tinted by boss effect color
    if (Number.isFinite(accent)) {
      g.fillStyle(accent, 0.12);
      g.fillEllipse(width * 0.5, height * 0.76, width * 0.9, 130);
    }

    // Broad stone platform with crisp seams and a warm illuminated edge.
    const groundTop = Math.round(height * 0.82);
    g.fillStyle(0x24283e, 1);
    g.fillRect(0, groundTop, width, height - groundTop);
    g.fillStyle(0xb17f5b, 1);
    g.fillRect(0, groundTop, width, 5);
    g.fillStyle(0x596078, 1);
    g.fillRect(0, groundTop + 5, width, 3);
    g.lineStyle(1, 0x707187, 0.38);
    for (let x = 28; x < width; x += 56) {
      g.lineBetween(x, groundTop + 10, x, height);
    }
    for (let y = groundTop + 20; y < height; y += 18) {
      g.lineBetween(0, y, width, y);
    }

    // Small floor runes glow in the subject's color.
    if (Number.isFinite(accent)) {
      g.fillStyle(accent, 0.64);
      for (const x of [width * 0.17, width * 0.5, width * 0.83]) {
        g.fillRect(x - 5, groundTop + 14, 10, 2);
        g.fillRect(x - 2, groundTop + 11, 4, 8);
      }
    }
  }

  private cleanup(): void {
    this.characterController?.destroy();
    this.bossController?.destroy();
    this.effectsController?.destroy();
    this.characterController = null;
    this.bossController = null;
    this.effectsController = null;
  }
}
