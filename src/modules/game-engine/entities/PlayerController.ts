import type Phaser from "phaser";
import { CharacterAnimationController } from "@/game/animations/CharacterAnimationController";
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

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly onInteractKey: () => void,
    character?: PlayableCharacterDefinition
  ) {
    const activeChar = character ?? getCharacterDefinition("swordsman");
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
    if (!body) return;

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
    const movement = computePlayerMovement({ left, right, jump }, isGrounded);

    this.sprite.setVelocityX(movement.velocityX);
    if (movement.velocityY !== null) {
      this.sprite.setVelocityY(movement.velocityY);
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

  destroy(): void {
    this.keys?.E.off("down", this.onInteractKey);
    this.animController?.destroy();
    this.animController = null;
  }
}
