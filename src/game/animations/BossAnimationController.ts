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
      this.sprite.setScale(this.baseScale);
      this.sprite.setAngle(0);
      this.sprite.clearTint();
      if (state === "defeat") {
        this.sprite.setAlpha(0.3);
        options?.onComplete?.();
        return;
      }
      if (state === "hurt") {
        this.sprite.setTint(0xfde047);
      } else if (state === "attack") {
        this.sprite.setTint(parseHexColor(this.boss.effectColorHex));
      }
      if (state !== "idle") {
        this.resetTimer = this.scene.time.delayedCall(220, () => {
          if (this.destroyed || !this.sprite.active) return;
          this.sprite.clearTint();
          options?.onComplete?.();
        });
      }
      return;
    }

    switch (state) {
      case "idle": {
        this.sprite.setAlpha(1);
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          y: this.baseY - 6,
          scaleY: this.baseScale * 1.02,
          duration: 1100,
          yoyo: true,
          repeat: -1,
          ease: "Sine.InOut",
        });
        break;
      }
      case "attack": {
        this.sprite.setTint(parseHexColor(this.boss.effectColorHex));
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          x: this.baseX - 28,
          scaleX: this.baseScale * 1.06,
          scaleY: this.baseScale * 1.06,
          duration: 180,
          yoyo: true,
          ease: "Power2.Out",
          onComplete: () => {
            if (this.destroyed || !this.sprite.active) return;
            this.sprite.x = this.baseX;
            this.sprite.setScale(this.baseScale);
            this.sprite.clearTint();
            options?.onComplete?.();
          },
        });
        break;
      }
      case "hurt": {
        this.sprite.setTint(0xfef08a);
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          x: this.baseX + 12,
          angle: 4,
          duration: 85,
          yoyo: true,
          repeat: 2,
          ease: "Sine.InOut",
          onComplete: () => {
            if (this.destroyed || !this.sprite.active) return;
            this.sprite.x = this.baseX;
            this.sprite.setAngle(0);
            this.sprite.clearTint();
            options?.onComplete?.();
          },
        });
        break;
      }
      case "defeat": {
        this.sprite.setTint(0xcbd5e1);
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          y: this.baseY - 14,
          alpha: 0.25,
          scaleX: this.baseScale * 0.88,
          scaleY: this.baseScale * 0.88,
          duration: 620,
          ease: "Sine.Out",
          onComplete: () => {
            if (this.destroyed || !this.sprite.active) return;
            options?.onComplete?.();
          },
        });
        break;
      }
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
