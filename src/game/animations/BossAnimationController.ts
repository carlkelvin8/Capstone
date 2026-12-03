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
        this.sprite.setAngle(-2 * dir);
        this.sprite.setPosition(this.baseX, this.baseY);
        this.sprite.setScale(this.baseScale * 1.03, this.baseScale * 0.97);
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          y: this.baseY - 10,
          angle: 2.2 * dir,
          scaleX: this.baseScale * 0.97,
          scaleY: this.baseScale * 1.05,
          duration: 860,
          yoyo: true,
          repeat: -1,
          ease: "Sine.InOut",
        });
        break;
      }
      case "attack": {
        this.sprite.setVisible(true);
        this.sprite.setAlpha(1);
        this.sprite.setTint(parseHexColor(this.boss.effectColorHex));
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          x: this.baseX + dir * 44,
          y: this.baseY - 12,
          angle: dir * 10,
          scaleX: this.baseScale * 1.15,
          scaleY: this.baseScale * 1.15,
          duration: 210,
          yoyo: true,
          ease: "Back.Out",
          onComplete: () => {
            if (this.destroyed || !this.sprite.active) return;
            this.sprite.setPosition(this.baseX, this.baseY);
            this.sprite.setAngle(0);
            this.sprite.setScale(this.baseScale);
            this.sprite.clearTint();
            options?.onComplete?.();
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
