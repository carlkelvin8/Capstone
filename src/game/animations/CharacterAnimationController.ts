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
        this.sprite.setPosition(this.baseX, this.baseY);
        this.sprite.setAngle(-1.5 * direction);
        this.sprite.setScale(this.baseScale * 1.02, this.baseScale * 0.98);
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          y: this.baseY - 6,
          angle: 1.5 * direction,
          scaleX: this.baseScale * 0.98,
          scaleY: this.baseScale * 1.04,
          duration: 620,
          yoyo: true,
          repeat: -1,
          ease: "Sine.InOut",
        });
        break;
      }
      case "walk": {
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          y: this.baseY - 5,
          scaleY: this.baseScale * 1.06,
          scaleX: this.baseScale * 0.96,
          angle: 3.5 * direction,
          duration: 165,
          yoyo: true,
          repeat: -1,
          ease: "Sine.InOut",
        });
        break;
      }
      case "jump": {
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          scaleY: this.baseScale * 1.1,
          scaleX: this.baseScale * 0.92,
          angle: -5 * direction,
          duration: 150,
          ease: "Quad.Out",
        });
        break;
      }
      case "fall": {
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          scaleY: this.baseScale * 0.94,
          scaleX: this.baseScale * 1.05,
          angle: 4 * direction,
          duration: 150,
          ease: "Quad.In",
        });
        break;
      }
      case "attack": {
        const accentColor = parseHexColor(this.character.attackStyle.effectColorHex);
        this.sprite.setTint(accentColor);
        // Phase 1: Wind-up anticipation (pull back & coil)
        this.activeTween = this.scene.tweens.add({
          targets: this.sprite,
          x: this.baseX - direction * 12,
          y: this.baseY + 3,
          angle: -11 * direction,
          scaleX: this.baseScale * 0.92,
          scaleY: this.baseScale * 1.07,
          duration: 85,
          ease: "Quad.Out",
          onComplete: () => {
            if (this.destroyed || !this.sprite.active) return;
            this.spawnSwordSwingEffect(direction, accentColor);
            // Phase 2: Explosive forward lunge & swing
            this.activeTween = this.scene.tweens.add({
              targets: this.sprite,
              x: this.baseX + direction * 38,
              y: this.baseY - 10,
              angle: 16 * direction,
              scaleX: this.baseScale * 1.14,
              scaleY: this.baseScale * 0.92,
              duration: 135,
              ease: "Back.Out",
              onComplete: () => {
                if (this.destroyed || !this.sprite.active) return;
                // Phase 3: Smooth follow-through recovery
                this.activeTween = this.scene.tweens.add({
                  targets: this.sprite,
                  x: this.baseX,
                  y: this.baseY,
                  angle: 0,
                  scaleX: this.baseScale,
                  scaleY: this.baseScale,
                  duration: 150,
                  ease: "Sine.InOut",
                  onComplete: () => {
                    if (this.destroyed || !this.sprite.active) return;
                    this.sprite.setPosition(this.baseX, this.baseY);
                    this.sprite.setScale(this.baseScale);
                    this.sprite.setAngle(0);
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

  public playFlourish(onComplete?: () => void): void {
    if (this.destroyed || !this.sprite.active) return;
    this.playState("attack", {
      force: true,
      onComplete: () => {
        if (!this.destroyed && this.sprite.active) {
          this.playState("idle", { force: true });
        }
        onComplete?.();
      },
    });
  }

  private spawnSwordSwingEffect(direction: number, accentColor: number): void {
    if (this.destroyed || this.reducedMotion || !this.scene?.add) return;

    const originX = this.baseX + direction * 26;
    const originY = this.baseY - 46;
    const isMelee = !this.character.attackStyle.projectile || this.character.slug === "swordsman";

    // Sweeping double-layered crescent slash arc
    const slash = this.scene.add
      .graphics()
      .setPosition(originX, originY)
      .setDepth(95);
    slash.lineStyle(8, 0xffffff, 0.96);
    slash.beginPath();
    slash.arc(0, 0, isMelee ? 46 : 36, -Math.PI * 0.48, Math.PI * 0.44, false);
    slash.strokePath();
    slash.lineStyle(14, accentColor, 0.55);
    slash.beginPath();
    slash.arc(0, 0, isMelee ? 46 : 36, -Math.PI * 0.48, Math.PI * 0.44, false);
    slash.strokePath();

    slash.setScale(direction * 0.65, 0.65).setAngle(-58 * direction);

    this.scene.tweens.add({
      targets: slash,
      angle: 48 * direction,
      scaleX: direction * 1.32,
      scaleY: 1.32,
      alpha: 0,
      duration: 280,
      ease: "Cubic.Out",
      onComplete: () => {
        if (slash.active) slash.destroy();
      },
    });

    // Visible gleaming sword blade swinging through the arc for melee / swordsman
    if (isMelee) {
      const blade = this.scene.add
        .graphics()
        .setPosition(originX - direction * 8, originY + 6)
        .setDepth(96);
      // Crossguard & hilt
      blade.fillStyle(0xfacc15, 1);
      blade.fillRect(-3, -6, 6, 12);
      blade.fillStyle(0x92400e, 1);
      blade.fillRect(-10, -2, 8, 4);
      // Glowing crystal blade
      blade.fillStyle(0xe0f2fe, 1);
      blade.fillTriangle(3, -5, 48, 0, 3, 5);
      blade.lineStyle(2, accentColor, 0.95);
      blade.strokeTriangle(3, -5, 48, 0, 3, 5);

      blade.setScale(direction, 1).setAngle(-75 * direction);

      this.scene.tweens.add({
        targets: blade,
        angle: 55 * direction,
        alpha: 0,
        duration: 240,
        ease: "Cubic.Out",
        onComplete: () => {
          if (blade.active) blade.destroy();
        },
      });
    }

    // Spark particles flying off the swing
    for (let i = 0; i < 5; i += 1) {
      const sparkAngle = (-0.6 + i * 0.3) * direction;
      const spark = this.scene.add
        .circle(originX + direction * 18, originY, 3.5, i % 2 === 0 ? 0xffffff : accentColor, 0.95)
        .setDepth(96);
      this.scene.tweens.add({
        targets: spark,
        x: originX + direction * (44 + i * 7),
        y: originY + Math.sin(sparkAngle) * 34,
        alpha: 0,
        scale: 0.2,
        duration: 240 + i * 25,
        ease: "Quad.Out",
        onComplete: () => {
          if (spark.active) spark.destroy();
        },
      });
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
