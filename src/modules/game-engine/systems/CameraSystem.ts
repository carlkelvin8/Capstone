import type Phaser from "phaser";

export class CameraSystem {
  configureFollow(
    scene: Phaser.Scene,
    target: Phaser.GameObjects.GameObject,
    worldWidth: number,
    worldHeight: number
  ): void {
    const camera = scene.cameras.main;
    camera.setBounds(0, 0, worldWidth, worldHeight);
    camera.startFollow(target, true, 0.12, 0.12);
  }
}
