import type Phaser from "phaser";
import { CharacterAnimationController } from "@/game/animations/CharacterAnimationController";
import { questSfx } from "@/game/audio/sound-effects";
import {
  getCharacterDefinition,
  type CharacterAnimState,
  type PlayableCharacterDefinition,
} from "@/modules/characters/registry";
import type { TouchInputState } from "../types";

export const PLAYER_MOVE_SPEED = 180;
export const PLAYER_JUMP_VELOCITY = -340;

export function computePlayerMovement(
  input: { left: boolean; right: boolean; jump: boolean },
  isGrounded: boolean
): { velocityX: number; velocityY: number | null; animation: string } {
  let velocityX = 0;
  if (input.left && !input.right) velocityX = -PLAYER_MOVE_SPEED;
  else if (input.right && !input.left) velocityX = PLAYER_MOVE_SPEED;

  const velocityY = input.jump && isGrounded ? PLAYER_JUMP_VELOCITY : null;

  const animation =
    !isGrounded || velocityY !== null
      ? "player-jump"
      : velocityX !== 0
        ? "player-walk"
        : "player-idle";

  return { velocityX, velocityY, animation };
}

export class PlayerController {
  public readonly sprite: Phaser.Physics.Arcade.Sprite;
  private readonly scene: Phaser.Scene;
  private readonly baseScale: number;
  private animController: CharacterAnimationController | null = null;
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys?: {
    A: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
    W: Phaser.Input.Keyboard.Key;
    E: Phaser.Input.Keyboard.Key;
    SPACE: Phaser.Input.Keyboard.Key;
  };
  private touchState: TouchInputState = { left: false, right: false, jump: false };
  private prevJumpHeld = false;
  private combatLockUntil = 0;
  private knockedOut = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly onInteractKey: () => void,
    character?: PlayableCharacterDefinition
  ) {
    this.scene = scene;
    const activeChar = character ?? getCharacterDefinition("swordsman");
    this.baseScale = activeChar.displayScale;
    const idleKey = `${activeChar.slug}-idle`;
    const hasCharacterTexture =
      typeof scene.textures?.exists === "function" &&
      scene.textures.exists(idleKey);

    this.sprite = hasCharacterTexture
      ? scene.physics.add.sprite(x, y, idleKey)
      : scene.physics.add.sprite(x, y, "player-sheet", 0);

    this.sprite.setCollideWorldBounds(true);

    if (hasCharacterTexture) {
      this.sprite.setOrigin(activeChar.origin.x, activeChar.origin.y);
      this.sprite.setScale(activeChar.displayScale);

      // Standardize world hitbox across all 5 selectable characters for equal gameplay fairness
      const sourceW = Math.round(
        activeChar.collision.width / activeChar.displayScale
      );
      const sourceH = Math.round(
        activeChar.collision.height / activeChar.displayScale
      );
      const offsetX = Math.round(
        (activeChar.spriteDimensions.width - sourceW) / 2
      );
      const offsetY = Math.round(activeChar.spriteDimensions.height * 0.96 - sourceH);

      this.sprite.setSize(sourceW, sourceH);
      this.sprite.setOffset(offsetX, offsetY);

      this.animController = new CharacterAnimationController({
        scene,
        sprite: this.sprite,
        character: activeChar,
        baseScale: activeChar.displayScale,
        baseX: x,
        baseY: y,
      });
      this.animController.playState("idle", { force: true });
    } else {
      this.sprite.setSize(22, 28);
    }

    if (scene.input.keyboard) {
      this.cursors = scene.input.keyboard.createCursorKeys();
      this.keys = {
        A: scene.input.keyboard.addKey("A"),
        D: scene.input.keyboard.addKey("D"),
        W: scene.input.keyboard.addKey("W"),
        E: scene.input.keyboard.addKey("E"),
        SPACE: scene.input.keyboard.addKey("SPACE"),
      };
      this.keys.E.on("down", this.onInteractKey);
    }
  }

  setTouchInput(next: TouchInputState): void {
    this.touchState = next;
  }

  update(): void {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body | null;
    if (!body || this.knockedOut) return;

    if (this.scene.time.now < this.combatLockUntil) {
      return;
    }

    const left = Boolean(
      this.cursors?.left.isDown || this.keys?.A.isDown || this.touchState.left
    );
    const right = Boolean(
      this.cursors?.right.isDown || this.keys?.D.isDown || this.touchState.right
    );
    const jump = Boolean(
      this.cursors?.up.isDown ||
        this.keys?.W.isDown ||
        this.keys?.SPACE.isDown ||
        this.touchState.jump
    );

    const isGrounded = body.blocked.down || body.touching.down;
    const jumpPressedEdge = jump && !this.prevJumpHeld;
    this.prevJumpHeld = jump;

    const movement = computePlayerMovement({ left, right, jump }, isGrounded);

    this.sprite.setVelocityX(movement.velocityX);
    if (movement.velocityY !== null) {
      this.sprite.setVelocityY(movement.velocityY);
      questSfx.jump(false);
      this.spawnFlapFeedback();
    } else if (jumpPressedEdge && !isGrounded) {
      // Flappy Bird x Mario mid-air flap boost!
      this.sprite.setVelocityY(-290);
      questSfx.jump(true);
      this.spawnFlapFeedback();
    }

    if (movement.velocityX < 0) {
      this.sprite.setFlipX(true);
      this.animController?.setFacing(true);
    } else if (movement.velocityX > 0) {
      this.sprite.setFlipX(false);
      this.animController?.setFacing(false);
    }

    if (this.animController) {
      const state: CharacterAnimState = !isGrounded
        ? body.velocity.y > 40
          ? "fall"
          : "jump"
        : movement.velocityX !== 0
          ? "walk"
          : "idle";
      this.animController.playState(state);
    } else {
      this.sprite.anims.play(movement.animation, true);
    }
  }

  public playCombatAction(state: "attack" | "hurt" | "victory"): void {
    if (this.knockedOut) return;
    this.scene.tweens.killTweensOf(this.sprite);

    if (state === "attack") {
      this.combatLockUntil = this.scene.time.now + 340;
      this.sprite.setFlipX(false);
      this.animController?.setFacing(false);
      this.sprite.setVelocityX(95);
      this.sprite.setVelocityY(-135);
      this.sprite.setTint(0xfef08a);
      this.scene.tweens.add({
        targets: this.sprite,
        scaleX: this.baseScale * 1.22,
        scaleY: this.baseScale * 0.88,
        angle: 10,
        duration: 130,
        yoyo: true,
        ease: "Back.Out",
        onComplete: () => {
          if (!this.sprite.active || this.knockedOut) return;
          this.sprite.setScale(this.baseScale);
          this.sprite.setAngle(0);
          this.sprite.clearTint();
        },
      });
      return;
    }

    if (state === "hurt") {
      this.combatLockUntil = this.scene.time.now + 460;
      // Knock hero backward & upward on Kalaban counter-attack hit!
      this.sprite.setVelocity(-155, -215);
      this.sprite.setTint(0xff3b5c);
      this.scene.tweens.add({
        targets: this.sprite,
        angle: -20,
        scaleX: this.baseScale * 0.86,
        scaleY: this.baseScale * 1.14,
        duration: 120,
        yoyo: true,
        repeat: 1,
        ease: "Sine.InOut",
        onComplete: () => {
          if (!this.sprite.active || this.knockedOut) return;
          this.sprite.setScale(this.baseScale);
          this.sprite.setAngle(0);
          this.sprite.clearTint();
        },
      });
      // Classic 2D arcade invulnerability blink frames
      this.scene.tweens.add({
        targets: this.sprite,
        alpha: 0.25,
        duration: 65,
        yoyo: true,
        repeat: 4,
        onComplete: () => {
          if (this.sprite.active && !this.knockedOut) {
            this.sprite.setAlpha(1);
          }
        },
      });
      return;
    }

    // Victory celebration hops!
    this.combatLockUntil = this.scene.time.now + 880;
    this.sprite.setVelocity(0, -260);
    this.sprite.setTint(0xfef08a);
    this.scene.tweens.add({
      targets: this.sprite,
      scaleX: this.baseScale * 1.14,
      scaleY: this.baseScale * 1.14,
      duration: 210,
      yoyo: true,
      repeat: 2,
      ease: "Sine.Out",
      onComplete: () => {
        if (!this.sprite.active) return;
        this.sprite.setScale(this.baseScale);
        this.sprite.clearTint();
      },
    });
  }

  public playKnockout(): void {
    this.knockedOut = true;
    this.combatLockUntil = Number.MAX_SAFE_INTEGER;
    this.scene.tweens.killTweensOf(this.sprite);
    this.sprite.setVelocity(-90, -190);
    this.sprite.setTint(0xfca5a5);
    this.sprite.setAlpha(1);
    this.scene.tweens.add({
      targets: this.sprite,
      angle: -88,
      scaleX: this.baseScale * 1.05,
      scaleY: this.baseScale * 0.9,
      duration: 360,
      ease: "Back.Out",
    });
  }

  public resetState(x: number, y: number): void {
    this.knockedOut = false;
    this.combatLockUntil = 0;
    this.prevJumpHeld = false;
    this.scene.tweens.killTweensOf(this.sprite);
    this.sprite.setPosition(x, y);
    this.sprite.setVelocity(0, 0);
    this.sprite.setAngle(0);
    this.sprite.setAlpha(1);
    this.sprite.clearTint();
    this.sprite.setScale(this.baseScale);
    this.sprite.setFlipX(false);
    this.animController?.setFacing(false);
    this.animController?.playState("idle", { force: true });
  }

  private spawnFlapFeedback(): void {
    if (!this.animController) return;
    this.sprite.setScale(this.baseScale * 0.9, this.baseScale * 1.12);
    this.scene.tweens.add({
      targets: this.sprite,
      scaleX: this.baseScale,
      scaleY: this.baseScale,
      duration: 150,
      ease: "Back.Out",
    });

    for (let i = 0; i < 3; i += 1) {
      const puff = this.scene.add
        .circle(
          this.sprite.x - 8 + i * 8,
          this.sprite.y - 4,
          4 - i * 0.8,
          0xe2e8f0,
          0.72
        )
        .setDepth(8);
      this.scene.tweens.add({
        targets: puff,
        y: puff.y + 10,
        alpha: 0,
        scale: 0.2,
        duration: 240,
        onComplete: () => puff.destroy(),
      });
    }
  }

  destroy(): void {
    this.keys?.E.off("down", this.onInteractKey);
    this.animController?.destroy();
    this.animController = null;
  }
}
