import type Phaser from "phaser";
import type { WorldQuestPayload } from "../types";

export interface SpawnedNpc {
  id: string;
  name: string;
  sprite: Phaser.Physics.Arcade.Sprite;
  quest: WorldQuestPayload | null;
}

export class NpcController {
  private npcs: SpawnedNpc[] = [];

  spawnFromMap(
    scene: Phaser.Scene,
    mapNpcs: Array<{ id: string; name: string; x: number; y: number }>,
    quests: WorldQuestPayload[]
  ): SpawnedNpc[] {
    const usedQuestIds = new Set<string>();

    this.npcs = mapNpcs.map((entry, idx) => {
      const sprite = scene.physics.add.sprite(entry.x, entry.y, "npc-sheet", 0);
      sprite.setImmovable(true);
      const body = sprite.body as Phaser.Physics.Arcade.Body | null;
      if (body) {
        body.setAllowGravity(false);
      }

      // Match quest by npcIdentifier first, then fallback to next unassigned quest
      let assignedQuest =
        quests.find(
          (q) => q.npcIdentifier === entry.name && !usedQuestIds.has(q.id)
        ) ?? null;

      if (!assignedQuest) {
        assignedQuest =
          quests.find((q) => !usedQuestIds.has(q.id)) ??
          quests[idx] ??
          quests[0] ??
          null;
      }

      if (assignedQuest) {
        usedQuestIds.add(assignedQuest.id);
      }

      return {
        id: entry.id,
        name: assignedQuest?.npcName ?? entry.name.replace(/_/g, " "),
        sprite,
        quest: assignedQuest,
      };
    });

    return this.npcs;
  }

  getAll(): SpawnedNpc[] {
    return this.npcs;
  }

  destroy(): void {
    for (const npc of this.npcs) {
      npc.sprite.destroy();
    }
    this.npcs = [];
  }
}
