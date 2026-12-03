import type { BossCharacterDefinition } from "@/modules/bosses/registry";
import type { GeneratedRunQuestion, RunSubject } from "@/game/quest-run/questions";

export type OpenWorldDirection = "north" | "east" | "south" | "west";

export type InteractableKind = "tree" | "rock" | "shrine" | "monster";

export interface ResourceNodeData {
  id: string;
  kind: "tree" | "rock";
  direction: OpenWorldDirection;
  x: number;
  y: number;
  label: string;
  harvested: boolean;
  /** Optional bonus question hidden inside certain ancient trees/rocks */
  hasQuestion: boolean;
}

export interface ShrineNodeData {
  id: string;
  direction: OpenWorldDirection;
  subject: RunSubject;
  x: number;
  y: number;
  label: string;
  cleared: boolean;
}

export interface MonsterNodeData {
  id: string;
  direction: OpenWorldDirection;
  subject: RunSubject;
  boss: BossCharacterDefinition;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  defeated: boolean;
}

export interface CompassReading {
  monsterId: string;
  name: string;
  direction: OpenWorldDirection;
  subject: RunSubject;
  distanceMeters: number;
  angleRad: number;
  arrow: string;
  defeated: boolean;
}

export interface ActiveEncounter {
  sourceKind: InteractableKind;
  sourceId: string;
  direction: OpenWorldDirection;
  title: string;
  subtitle: string;
  question: GeneratedRunQuestion;
  monsterId?: string;
}

export interface WorldFxEvent {
  seq: number;
  kind: "tree" | "rock" | "shrine" | "hit" | "defeat" | "hurt";
  x: number;
  y: number;
  text: string;
  color: string;
}

export interface OpenWorldSnapshot {
  heroX: number;
  heroY: number;
  currentZone: {
    name: string;
    subtitle: string;
    color: string;
  };
  hearts: number;
  maxHearts: number;
  wood: number;
  stone: number;
  shrinesCleared: number;
  totalShrines: number;
  monstersDefeated: number;
  totalMonsters: number;
  treesPulled: number;
  rocksCleared: number;
  nearestPrompt: string | null;
  compass: CompassReading[];
  nearestMonster: CompassReading | null;
  encounter: ActiveEncounter | null;
  lastMessage: string;
  fxEvent: WorldFxEvent | null;
  victory: boolean;
}
