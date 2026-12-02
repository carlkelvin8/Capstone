import type Phaser from "phaser";
import type { TiledMapDefinition } from "../schemas";

export interface ParsedWorldEntities {
  spawn: { x: number; y: number };
  npcs: Array<{ id: string; name: string; x: number; y: number }>;
  portals: Array<{ id: string; name: string; x: number; y: number }>;
}

export class TilemapSystem {
  public readonly worldWidthPx: number;
  public readonly worldHeightPx: number;

  constructor(private readonly mapData: TiledMapDefinition) {
    this.worldWidthPx = mapData.width * mapData.tilewidth;
    this.worldHeightPx = mapData.height * mapData.tileheight;
  }

  buildPlatforms(scene: Phaser.Scene): Phaser.Physics.Arcade.StaticGroup {
    const platforms = scene.physics.add.staticGroup();
    const tileLayer = this.mapData.layers.find((l) => l.type === "tilelayer");
    if (!tileLayer || tileLayer.type !== "tilelayer") {
      return platforms;
    }

    const { tilewidth, tileheight } = this.mapData;
    for (let row = 0; row < tileLayer.height; row++) {
      for (let col = 0; col < tileLayer.width; col++) {
        const gid = tileLayer.data[row * tileLayer.width + col] ?? 0;
        if (gid === 0) continue;

        const textureKey = gid === 2 ? "tile-stone" : "tile-ground";
        const tile = platforms.create(
          col * tilewidth + tilewidth / 2,
          row * tileheight + tileheight / 2,
          textureKey
        ) as Phaser.Physics.Arcade.Image;
        tile.refreshBody();
      }
    }

    return platforms;
  }

  extractEntities(): ParsedWorldEntities {
    const result: ParsedWorldEntities = {
      spawn: { x: 96, y: 256 },
      npcs: [],
      portals: [],
    };

    const objectLayer = this.mapData.layers.find(
      (l) => l.type === "objectgroup"
    );
    if (!objectLayer || objectLayer.type !== "objectgroup") {
      return result;
    }

    for (const obj of objectLayer.objects) {
      const centerX = obj.x + (obj.width || 32) / 2;
      const centerY = obj.y + (obj.height || 32) / 2;

      if (obj.type === "spawn") {
        result.spawn = { x: centerX, y: centerY };
      } else if (obj.type === "npc") {
        result.npcs.push({
          id: `npc-${obj.id}`,
          name: obj.name || `Guide ${obj.id}`,
          x: centerX,
          y: centerY,
        });
      } else if (obj.type === "portal") {
        result.portals.push({
          id: `portal-${obj.id}`,
          name: obj.name || "Exit Portal",
          x: centerX,
          y: centerY,
        });
      }
    }

    return result;
  }
}
