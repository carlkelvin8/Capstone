import type Phaser from "phaser";

export class CollisionSystem {
  private colliders: Phaser.Physics.Arcade.Collider[] = [];

  registerPlatformCollisions(
    scene: Phaser.Scene,
    entities: Phaser.GameObjects.GameObject[],
    platforms: Phaser.Physics.Arcade.StaticGroup
  ): void {
    for (const entity of entities) {
      const collider = scene.physics.add.collider(entity, platforms);
      this.colliders.push(collider);
    }
  }

  destroy(): void {
    for (const collider of this.colliders) {
      collider.destroy();
    }
    this.colliders = [];
  }
}
