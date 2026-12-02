import type * as Phaser from "phaser";
import type {
  CharacterAnimState,
  PlayableCharacterDefinition,
} from "@/modules/characters/registry";

export interface CharacterAnimationControllerOptions {
  scene: Phaser.Scene;
  sprite: Phaser.GameObjects.Sprite | Phaser.Physics.Arcade.Sprite;
  character: PlayableCharacterDefinition;
  baseScale?: number;
  baseX?: number;
  baseY?: number;
  facingLeft?: boolean;
  reducedMotion?: boolean;
}

function parseHexColor(hex: string, fallback = 0x38bdf8): number {
  const cleaned = hex.replace("#", "").trim();
  const parsed = Number.parseInt(cleaned, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export class CharacterAnimationController {
  private readonly scene: Phaser.Scene;
  private readonly sprite: Phaser.GameObjects.Sprite | Phaser.Physics.Arcade.Sprite;
  private readonly character: PlayableCharacterDefinition;
  private baseScale: number;
  private baseX: number;
  private baseY: number;
  private facingLeft: boolean;
  private reducedMotion: boolean;
  private currentState: CharacterAnimState = "idle";
  private activeTween: Phaser.Tweens.Tween | null = null;
  private resetTimer: Phaser.Time.TimerEvent | null = null;
  private destroyed = false;

  constructor(options: CharacterAnimationControllerOptions) {
    this.scene = options.scene;
    this.sprite = options.sprite;
    this.character = options.character;
    this.baseScale = options.baseScale ?? options.character.displayScale;
    this.baseX = options.baseX ?? options.sprite.x;
    this.baseY = options.baseY ?? options.sprite.y;
    this.facingLeft = options.facingLeft ?? false;
    this.reducedMotion = options.reducedMotion ?? false;

    this.sprite.setScale(this.baseScale);
    this.sprite.setFlipX(this.facingLeft);
  }

  public getState(): CharacterAnimState {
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

  public setFacing(left: boolean): void {
    this.facingLeft = left;
    if (!this.destroyed && this.sprite.active) {
      this.sprite.setFlipX(left);
    }
  }

  public setAnchorPosition(x: number, y: number): void {
    this.baseX = x;
    this.baseY = y;
  }

  public playState(
    state: CharacterAnimState,
    options?: { force?: boolean; onComplete?: () => void }
  ): void {
    if (this.destroyed || !this.sprite.active) return;

    const isLoopState = state === "idle" || state === "walk";
    if (isLoopState && this.currentState === state && !options?.force) {
      return;
    }

    this.currentState = state;
    this.stopMotion(false);
    this.applyPoseTextureOrSheet(state);

    if (this.reducedMotion) {
      this.sprite.setScale(this.baseScale);
      this.sprite.setAngle(0);
      this.sprite.clearTint();
      if (state === "hurt") {
        this.sprite.setTint(0xfca5a5);
        this.resetTimer = this.scene.time.delayedCall(180, () => {
          if (this.destroyed || !this.sprite.active) return;
          this.sprite.clearTint();
          options?.onComplete?.();
        });
      } else if (state === "attack" || state === "victory") {
        this.sprite.setTint(parseHexColor(this.character.attackStyle.effectColorHex));
        this.resetTimer = this.scene.time.delayedCall(220, () => {
          if (this.destroyed || !this.sprite.active) return;
          this.sprite.clearTint();
          options?.onComplete?.();
        });
      } else {
        options?.onComplete?.();
      }
      return;
    }

    const direction = this.facingLeft ? -1 : 1;

    switch (state) {
      case "idle": {
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          scaleY: this.baseScale * 1.03,
          duration: 680,
          yoyo: true,
          repeat: -1,
          ease: "Sine.InOut",
        });
        break;
      }
      case "walk": {
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          scaleY: this.baseScale * 1.05,
          angle: 2.5 * direction,
          duration: 180,
          yoyo: true,
          repeat: -1,
          ease: "Sine.InOut",
        });
        break;
      }
      case "jump": {
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          scaleY: this.baseScale * 1.08,
          scaleX: this.baseScale * 0.94,
          duration: 160,
          ease: "Quad.Out",
        });
        break;
      }
      case "fall": {
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          scaleY: this.baseScale * 0.95,
          scaleX: this.baseScale * 1.04,
          duration: 160,
          ease: "Quad.In",
        });
        break;
      }
      case "attack": {
        this.sprite.setTint(parseHexColor(this.character.attackStyle.effectColorHex));
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          x: this.baseX + direction * 28,
          scaleX: this.baseScale * 1.08,
          scaleY: this.baseScale * 0.96,
          duration: 150,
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
        this.sprite.setTint(0xfca5a5);
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          x: this.baseX - direction * 14,
          angle: -6 * direction,
          duration: 110,
          yoyo: true,
          repeat: 1,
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
      case "victory": {
        this.sprite.setTint(0xfef08a);
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          y: this.baseY - 22,
          scaleX: this.baseScale * 1.07,
          scaleY: this.baseScale * 1.07,
          duration: 240,
          yoyo: true,
          repeat: 2,
          ease: "Sine.Out",
          onComplete: () => {
            if (this.destroyed || !this.sprite.active) return;
            this.sprite.y = this.baseY;
            this.sprite.setScale(this.baseScale);
            this.sprite.clearTint();
            options?.onComplete?.();
          },
        });
        break;
      }
    }
  }

  private applyPoseTextureOrSheet(state: CharacterAnimState): void {
    const animKey = `${this.character.slug}-${state}`;
    if (
      this.character.animationMode === "spritesheet" &&
      this.scene.anims.exists(animKey)
    ) {
      this.sprite.anims.play(animKey, true);
      return;
    }

    const poseKey = `${this.character.slug}-${state === "fall" ? "jump" : state}`;
    if (this.scene.textures.exists(poseKey)) {
      this.sprite.setTexture(poseKey);
    } else {
      const idleKey = `${this.character.slug}-idle`;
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
