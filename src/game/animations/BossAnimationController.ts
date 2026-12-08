import type * as Phaser from "phaser";
import type {
  BossAnimState,
  BossCharacterDefinition,
} from "@/modules/bosses/registry";

export interface BossAnimationControllerOptions {
  scene: Phaser.Scene;
  sprite: Phaser.GameObjects.Sprite;
  boss: BossCharacterDefinition;
  baseScale?: number;
  baseX?: number;
  baseY?: number;
  reducedMotion?: boolean;
}

function parseHexColor(hex: string, fallback = 0x38bdf8): number {
  const cleaned = hex.replace("#", "").trim();
  const parsed = Number.parseInt(cleaned, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export class BossAnimationController {
  private readonly scene: Phaser.Scene;
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly boss: BossCharacterDefinition;
  private baseScale: number;
  private baseX: number;
  private baseY: number;
  private reducedMotion: boolean;
  private currentState: BossAnimState = "idle";
  private facingLeft = true;
  private activeTween: Phaser.Tweens.Tween | null = null;
  private resetTimer: Phaser.Time.TimerEvent | null = null;
  private destroyed = false;

  constructor(options: BossAnimationControllerOptions) {
    this.scene = options.scene;
    this.sprite = options.sprite;
    this.boss = options.boss;
    this.baseScale = options.baseScale ?? 0.92;
    this.baseX = options.baseX ?? options.sprite.x;
    this.baseY = options.baseY ?? options.sprite.y;
    this.reducedMotion = options.reducedMotion ?? false;

    this.sprite.setScale(this.baseScale);
    this.sprite.setFlipX(this.facingLeft);
  }

  public setFacingLeft(facingLeft: boolean): void {
    this.facingLeft = facingLeft;
    if (!this.destroyed && this.sprite.active) {
      this.sprite.setFlipX(facingLeft);
    }
  }

  public faceTarget(targetX: number): void {
    if (this.currentState === "defeat") return;
    this.setFacingLeft(targetX < this.baseX);
  }

  public playReaction(
    kind: "alert" | "taunt",
    onComplete?: () => void
  ): void {
    if (
      this.destroyed ||
      !this.sprite.active ||
      this.currentState !== "idle"
    ) {
      return;
    }
    if (this.reducedMotion) {
      this.sprite.setTint(parseHexColor(this.boss.effectColorHex));
      this.resetTimer = this.scene.time.delayedCall(220, () => {
        if (!this.destroyed && this.sprite.active) {
          this.sprite.clearTint();
          onComplete?.();
        }
      });
      return;
    }

    const dir = this.facingLeft ? -1 : 1;
    this.stopMotion(false);
    this.sprite.setTint(
      kind === "alert" ? 0xfef08a : parseHexColor(this.boss.effectColorHex)
    );
    this.activeTween = this.scene.tweens.add({
      targets: this.sprite,
      x: this.baseX + dir * (kind === "taunt" ? 16 : 8),
      y: this.baseY - (kind === "taunt" ? 18 : 12),
      scaleX: this.baseScale * 1.09,
      scaleY: this.baseScale * 0.92,
      angle: dir * 5,
      duration: kind === "taunt" ? 180 : 140,
      yoyo: true,
      ease: "Back.Out",
      onComplete: () => {
        if (this.destroyed || !this.sprite.active) return;
        this.sprite.clearTint();
        this.playState("idle", { force: true });
        onComplete?.();
      },
    });
  }

  public getState(): BossAnimState {
    return this.currentState;
  }

  public setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
    if (enabled) {
      this.stopMotion(true);
    } else {
      this.playState(this.currentState, { force: true });
    }
  }

  public playState(
    state: BossAnimState,
    options?: { force?: boolean; onComplete?: () => void }
  ): void {
    if (this.destroyed || !this.sprite.active) return;

    if (state === "idle" && this.currentState === "idle" && !options?.force) {
      return;
    }

    this.currentState = state;
    this.stopMotion(false);
    this.applyPoseTextureOrSheet(state);

    if (this.reducedMotion) {
      this.sprite.setVisible(true);
      this.sprite.setScale(this.baseScale);
      this.sprite.setAngle(0);
      this.sprite.clearTint();
      if (state === "defeat") {
        this.sprite.setAlpha(0);
        this.sprite.setVisible(false);
        options?.onComplete?.();
        return;
      }
      if (state === "hurt") {
        this.sprite.setTint(0xff2a55);
      } else if (state === "attack") {
        this.sprite.setTint(parseHexColor(this.boss.effectColorHex));
      }
      if (state !== "idle") {
        this.resetTimer = this.scene.time.delayedCall(260, () => {
          if (this.destroyed || !this.sprite.active) return;
          this.sprite.clearTint();
          options?.onComplete?.();
        });
      }
      return;
    }

    const dir = this.facingLeft ? -1 : 1;

    switch (state) {
      case "idle": {
        this.sprite.setVisible(true);
        this.sprite.setAlpha(1);
        this.sprite.setAngle(-3.2 * dir);
        this.sprite.setPosition(this.baseX, this.baseY);
        this.sprite.setScale(this.baseScale * 1.04, this.baseScale * 0.96);
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          y: this.baseY - 14,
          angle: 3.5 * dir,
          scaleX: this.baseScale * 0.96,
          scaleY: this.baseScale * 1.07,
          duration: 720,
          yoyo: true,
          repeat: -1,
          ease: "Sine.InOut",
        });
        break;
      }
      case "attack": {
        this.sprite.setVisible(true);
        this.sprite.setAlpha(1);
        const bossColor = parseHexColor(this.boss.effectColorHex);
        this.sprite.setTint(0xfef08a);
        // Phase 1: Menacing wind-up telegraph (pull back & coil)
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          x: this.baseX - dir * 16,
          y: this.baseY - 14,
          angle: -dir * 9,
          scaleX: this.baseScale * 0.94,
          scaleY: this.baseScale * 1.08,
          duration: 110,
          ease: "Quad.Out",
          onComplete: () => {
            if (this.destroyed || !this.sprite.active) return;
            this.sprite.setTint(bossColor);
            this.spawnVillainSwingEffect(dir, bossColor);
            // Phase 2: Explosive forward lunge & heavy swing
            this.activeTween = this.scene.tweens.add({
              targets: this.sprite,
              x: this.baseX + dir * 50,
              y: this.baseY - 6,
              angle: dir * 14,
              scaleX: this.baseScale * 1.18,
              scaleY: this.baseScale * 0.92,
              duration: 160,
              ease: "Back.Out",
              onComplete: () => {
                if (this.destroyed || !this.sprite.active) return;
                // Phase 3: Smooth recovery
                this.activeTween = this.scene.tweens.add({
                  targets: this.sprite,
                  x: this.baseX,
                  y: this.baseY,
                  angle: 0,
                  scaleX: this.baseScale,
                  scaleY: this.baseScale,
                  duration: 180,
                  ease: "Sine.InOut",
                  onComplete: () => {
                    if (this.destroyed || !this.sprite.active) return;
                    this.sprite.setPosition(this.baseX, this.baseY);
                    this.sprite.setAngle(0);
                    this.sprite.setScale(this.baseScale);
                    this.sprite.clearTint();
                    options?.onComplete?.();
                  },
                });
              },
            });
          },
        });
        break;
      }
      case "hurt": {
        this.sprite.setVisible(true);
        this.sprite.setAlpha(1);
        if (typeof this.sprite.setTintFill === "function") {
          this.sprite.setTintFill(0xffffff);
        } else {
          this.sprite.setTint(0xff2a55);
        }
        this.resetTimer = this.scene.time.delayedCall(75, () => {
          if (this.destroyed || !this.sprite.active) return;
          this.sprite.setTint(0xff3b5c);
        });
        this.sprite.setScale(this.baseScale * 0.82, this.baseScale * 1.18);
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          x: this.baseX - dir * 30,
          y: this.baseY - 14,
          angle: -dir * 14,
          scaleX: this.baseScale * 1.06,
          scaleY: this.baseScale * 0.92,
          duration: 95,
          yoyo: true,
          repeat: 2,
          ease: "Quad.Out",
          onComplete: () => {
            if (this.destroyed || !this.sprite.active) return;
            this.sprite.setPosition(this.baseX, this.baseY);
            this.sprite.setScale(this.baseScale);
            this.sprite.setAngle(0);
            this.sprite.clearTint();
            options?.onComplete?.();
          },
        });
        break;
      }
      case "defeat": {
        this.sprite.setVisible(true);
        this.sprite.setTint(0xff3b5c);
        // Stage 1: Rapid boss overload shudder + flash
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          x: this.baseX + 18,
          angle: 11,
          scaleX: this.baseScale * 1.08,
          scaleY: this.baseScale * 0.92,
          duration: 75,
          yoyo: true,
          repeat: 5,
          ease: "Sine.InOut",
          onYoyo: () => {
            if (!this.destroyed && this.sprite.active) {
              this.sprite.setTint(0xfef08a);
            }
          },
          onRepeat: () => {
            if (!this.destroyed && this.sprite.active) {
              this.sprite.setTint(0xff3b5c);
            }
          },
          onComplete: () => {
            if (this.destroyed || !this.sprite.active) return;
            // Stage 2: Classic Mario/2D Boss topple, spin-fall & vanish!
            this.sprite.setTint(0x94a3b8);
            this.activeTween = this.scene.tweens.add({
              targets: this.sprite,
              x: this.baseX + 26,
              y: this.baseY + 28,
              angle: 96,
              alpha: 0,
              scaleX: this.baseScale * 1.12,
              scaleY: this.baseScale * 0.16,
              duration: 560,
              ease: "Back.In",
              onComplete: () => {
                if (this.destroyed || !this.sprite.active) return;
                this.sprite.setVisible(false);
                options?.onComplete?.();
              },
            });
          },
        });
        break;
      }
    }
  }

  private spawnVillainSwingEffect(dir: number, bossColor: number): void {
    if (this.destroyed || this.reducedMotion || !this.scene?.add) return;

    const originX = this.baseX + dir * 36;
    const originY = this.baseY - 68;

    // Sweeping villain dark-energy slash arc
    const slash = this.scene.add
      .graphics()
      .setPosition(originX, originY)
      .setDepth(95);
    slash.lineStyle(9, 0xffffff, 0.94);
    slash.beginPath();
    slash.arc(0, 0, 56, -Math.PI * 0.5, Math.PI * 0.45, false);
    slash.strokePath();
    slash.lineStyle(18, bossColor, 0.58);
    slash.beginPath();
    slash.arc(0, 0, 56, -Math.PI * 0.5, Math.PI * 0.45, false);
    slash.strokePath();

    slash.setScale(dir * 0.72, 0.72).setAngle(-60 * dir);

    this.scene.tweens.add({
      targets: slash,
      angle: 50 * dir,
      scaleX: dir * 1.38,
      scaleY: 1.38,
      alpha: 0,
      duration: 300,
      ease: "Cubic.Out",
      onComplete: () => {
        if (slash.active) slash.destroy();
      },
    });

    // Villain heavy claw/blade sweep
    const blade = this.scene.add
      .graphics()
      .setPosition(originX - dir * 10, originY + 8)
      .setDepth(96);
    blade.fillStyle(0xfef08a, 1);
    blade.fillTriangle(0, -8, 58, 0, 0, 8);
    blade.lineStyle(2.5, bossColor, 0.95);
    blade.strokeTriangle(0, -8, 58, 0, 0, 8);
    blade.setScale(dir, 1).setAngle(-78 * dir);

    this.scene.tweens.add({
      targets: blade,
      angle: 54 * dir,
      alpha: 0,
      duration: 250,
      ease: "Cubic.Out",
      onComplete: () => {
        if (blade.active) blade.destroy();
      },
    });

    // Impact sparks
    for (let i = 0; i < 6; i += 1) {
      const sparkAngle = (-0.7 + i * 0.28) * dir;
      const spark = this.scene.add
        .circle(originX + dir * 20, originY, 4, i % 2 === 0 ? 0xfef08a : bossColor, 0.95)
        .setDepth(96);
      this.scene.tweens.add({
        targets: spark,
        x: originX + dir * (50 + i * 8),
        y: originY + Math.sin(sparkAngle) * 42,
        alpha: 0,
        scale: 0.2,
        duration: 260 + i * 25,
        ease: "Quad.Out",
        onComplete: () => {
          if (spark.active) spark.destroy();
        },
      });
    }
  }

  private applyPoseTextureOrSheet(state: BossAnimState): void {
    const animKey = `${this.boss.slug}-${state}`;
    if (
      this.boss.animationMode === "spritesheet" &&
      this.scene.anims.exists(animKey)
    ) {
      this.sprite.anims.play(animKey, true);
      return;
    }

    const poseKey = `${this.boss.slug}-${state}`;
    if (this.scene.textures.exists(poseKey)) {
      this.sprite.setTexture(poseKey);
    } else {
      const idleKey = `${this.boss.slug}-idle`;
      if (this.scene.textures.exists(idleKey)) {
        this.sprite.setTexture(idleKey);
      }
    }
  }

  private stopMotion(resetPosition: boolean): void {
    if (this.activeTween) {
      this.activeTween.stop();
      this.activeTween = null;
    }
    if (this.resetTimer) {
      this.resetTimer.remove(false);
      this.resetTimer = null;
    }
    if (!this.destroyed && this.sprite.active) {
      this.sprite.setScale(this.baseScale);
      this.sprite.setAngle(0);
      this.sprite.clearTint();
      if (resetPosition) {
        this.sprite.x = this.baseX;
        this.sprite.y = this.baseY;
      }
    }
  }

  public destroy(): void {
    this.destroyed = true;
    this.stopMotion(false);
  }
}
