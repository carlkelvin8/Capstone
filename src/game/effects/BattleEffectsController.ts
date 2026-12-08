import type * as Phaser from "phaser";

export interface BattleEffectsControllerOptions {
  scene: Phaser.Scene;
  reducedMotion?: boolean;
}

export interface StrikeEffectPayload {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  colorHex: string;
  textureKey?: string;
  characterSlug?: string;
  label?: string;
}

const MAX_PARTICLES_PER_BURST = 10;

function parseHexColor(hex: string, fallback = 0x38bdf8): number {
  const cleaned = hex.replace("#", "").trim();
  const parsed = Number.parseInt(cleaned, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export class BattleEffectsController {
  private readonly scene: Phaser.Scene;
  private reducedMotion: boolean;
  private readonly trackedObjects = new Set<Phaser.GameObjects.GameObject>();
  private destroyed = false;

  constructor(options: BattleEffectsControllerOptions) {
    this.scene = options.scene;
    this.reducedMotion = options.reducedMotion ?? false;
  }

  public setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
  }

  public playStrike(payload: StrikeEffectPayload): void {
    if (this.destroyed) return;
    const color = parseHexColor(payload.colorHex);

    if (this.reducedMotion) {
      this.spawnFloatingLabel(payload.toX, payload.toY - 56, payload.label ?? "!", payload.colorHex);
      return;
    }

    const useSprite = Boolean(
      payload.textureKey && this.scene.textures.exists(payload.textureKey)
    );

    let projectile: Phaser.GameObjects.GameObject;
    if (payload.characterSlug === "archer") {
      const arrow = this.scene.add.graphics().setPosition(payload.fromX, payload.fromY);
      arrow.lineStyle(4, 0x4ade80, 1);
      arrow.lineBetween(-18, 0, 18, 0);
      arrow.fillStyle(0xbbf7d0, 1);
      arrow.fillTriangle(18, -6, 30, 0, 18, 6);
      projectile = arrow;
    } else if (payload.characterSlug === "carl-manahan") {
      const laser = this.scene.add
        .rectangle(payload.fromX, payload.fromY, 44, 6, 0x38bdf8, 0.96)
        .setStrokeStyle(2, 0xe0f2fe, 1);
      projectile = laser;
    } else if (useSprite && payload.textureKey) {
      projectile = this.scene.add
        .sprite(payload.fromX, payload.fromY, payload.textureKey)
        .setScale(0.36);
    } else {
      projectile = this.scene.add
        .circle(payload.fromX, payload.fromY, 10, color, 0.92);
    }

    (projectile as Phaser.GameObjects.Components.Depth & Phaser.GameObjects.GameObject).setDepth(25);
    this.trackedObjects.add(projectile);

    this.scene.tweens.add({
      targets: projectile,
      x: payload.toX,
      y: payload.toY,
      angle: payload.characterSlug === "archer" || payload.characterSlug === "carl-manahan" ? 0 : 360,
      duration: payload.characterSlug === "archer" || payload.characterSlug === "carl-manahan" ? 185 : 240,
      ease: "Cubic.Out",
      onComplete: () => {
        this.trackedObjects.delete(projectile);
        if (projectile.active) projectile.destroy();
        if (this.destroyed) return;
        this.spawnImpactBurst(payload.toX, payload.toY, color, payload.textureKey);
        if (payload.label) {
          this.spawnFloatingLabel(payload.toX, payload.toY - 58, payload.label, payload.colorHex);
        }
      },
    });
  }

  public playVictoryBurst(x: number, y: number, colorHex: string, textureKey?: string): void {
    if (this.destroyed || this.reducedMotion) return;
    const color = parseHexColor(colorHex, 0xfacc15);
    this.spawnImpactBurst(x, y, color, textureKey);
  }

  private spawnImpactBurst(
    x: number,
    y: number,
    color: number,
    textureKey?: string
  ): void {
    const useSprite = Boolean(textureKey && this.scene.textures.exists(textureKey));

    // Glowing 2D X-Slash cross + expanding shockwave ring
    const slashX = this.scene.add.graphics().setDepth(27);
    slashX.lineStyle(5, 0xffffff, 1);
    slashX.lineBetween(x - 26, y - 26, x + 26, y + 26);
    slashX.lineBetween(x + 26, y - 26, x - 26, y + 26);
    slashX.lineStyle(9, color, 0.55);
    slashX.lineBetween(x - 26, y - 26, x + 26, y + 26);
    slashX.lineBetween(x + 26, y - 26, x - 26, y + 26);
    this.trackedObjects.add(slashX);
    this.scene.tweens.add({
      targets: slashX,
      scaleX: 1.35,
      scaleY: 1.35,
      alpha: 0,
      duration: 260,
      ease: "Quad.Out",
      onComplete: () => {
        this.trackedObjects.delete(slashX);
        if (slashX.active) slashX.destroy();
      },
    });

    const ring = this.scene.add
      .circle(x, y, 14, 0xffffff, 0)
      .setStrokeStyle(3.5, color, 0.95)
      .setDepth(26.5);
    this.trackedObjects.add(ring);
    this.scene.tweens.add({
      targets: ring,
      scale: 2.8,
      alpha: 0,
      duration: 340,
      ease: "Cubic.Out",
      onComplete: () => {
        this.trackedObjects.delete(ring);
        if (ring.active) ring.destroy();
      },
    });

    for (let i = 0; i < MAX_PARTICLES_PER_BURST; i += 1) {
      const angle = (Math.PI * 2 * i) / MAX_PARTICLES_PER_BURST;
      const dist = 28 + (i % 3) * 14;
      const particle: Phaser.GameObjects.Sprite | Phaser.GameObjects.Arc =
        useSprite && textureKey
          ? this.scene.add.sprite(x, y, textureKey).setScale(0.18).setAlpha(0.9)
          : this.scene.add.circle(x, y, 4, color, 0.9);

      particle.setDepth(26);
      this.trackedObjects.add(particle);

      this.scene.tweens.add({
        targets: particle,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        alpha: 0,
        scale: 0.04,
        duration: 340,
        ease: "Quad.Out",
        onComplete: () => {
          this.trackedObjects.delete(particle);
          if (particle.active) particle.destroy();
        },
      });
    }
  }

  private spawnFloatingLabel(x: number, y: number, label: string, colorHex: string): void {
    const text = this.scene.add
      .text(x, y, label, {
        fontFamily: "system-ui, sans-serif",
        fontSize: "15px",
        fontStyle: "bold",
        color: "#ffffff",
        stroke: colorHex,
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(30);

    this.trackedObjects.add(text);

    this.scene.tweens.add({
      targets: text,
      y: y - 24,
      alpha: 0,
      duration: 650,
      ease: "Sine.Out",
      onComplete: () => {
        this.trackedObjects.delete(text);
        if (text.active) text.destroy();
      },
    });
  }

  public destroy(): void {
    this.destroyed = true;
    for (const obj of this.trackedObjects) {
      if (obj.active) {
        obj.destroy();
      }
    }
    this.trackedObjects.clear();
  }
}
