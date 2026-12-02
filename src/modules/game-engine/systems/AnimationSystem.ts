import type Phaser from "phaser";

export class AnimationSystem {
  static registerPlayerAnimations(scene: Phaser.Scene): void {
    if (!scene.anims.exists("player-idle")) {
      scene.anims.create({
        key: "player-idle",
        frames: [{ key: "player-sheet", frame: 0 }],
        frameRate: 4,
        repeat: -1,
      });
    }

    if (!scene.anims.exists("player-walk")) {
      scene.anims.create({
        key: "player-walk",
        frames: scene.anims.generateFrameNumbers("player-sheet", {
          start: 1,
          end: 2,
        }),
        frameRate: 8,
        repeat: -1,
      });
    }

    if (!scene.anims.exists("player-jump")) {
      scene.anims.create({
        key: "player-jump",
        frames: [{ key: "player-sheet", frame: 3 }],
        frameRate: 4,
        repeat: 0,
      });
    }
  }
}
