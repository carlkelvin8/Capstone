import type { PlayableCharacterDefinition } from "@/modules/characters/registry";
import type { StudentQuestRuntime } from "@/modules/quest-engine/types";

export type WorldQuestPayload = StudentQuestRuntime;

export interface AuthorizedGameWorldPayload {
  playerId: string;
  worldId: string;
  worldTitle: string;
  subjectName: string;
  tiledMapPath: string;
  spawnX: number;
  spawnY: number;
  studentXp: number;
  studentLevel: number;
  selectedCharacter: PlayableCharacterDefinition;
  quests: StudentQuestRuntime[];
}

export interface SavedPlayerState {
  playerX: number;
  playerY: number;
  activeQuestId: string | null;
}

export interface TouchInputState {
  left: boolean;
  right: boolean;
  jump: boolean;
}
