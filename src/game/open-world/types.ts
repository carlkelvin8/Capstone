import type { BossCharacterDefinition } from "@/modules/bosses/registry";
import type { GeneratedRunQuestion, RunSubject } from "@/game/quest-run/questions";

export type OpenWorldDirection = "north" | "east" | "south" | "west";

export type InteractableKind = "tree" | "rock" | "shrine" | "goblin" | "monster";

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

export interface GoblinNodeData {
  id: string;
  direction: OpenWorldDirection;
  stepIndex: number; // 1..9 within chapter
  subject: RunSubject;
  name: string;
  storyBeat: string;
  x: number;
  y: number;
  defeated: boolean;
}

export interface MonsterNodeData {
  id: string;
  direction: OpenWorldDirection;
  subject: RunSubject;
  boss: BossCharacterDefinition;
  storyIntro: string;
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

export interface QuestTargetReading {
  kind: "goblin" | "monster";
  targetId: string;
  direction: OpenWorldDirection;
  label: string;
  stepNumber: number; // 1..9 for goblin, 10 for boss
  totalSteps: number; // 10
  distanceMeters: number;
  angleRad: number;
  arrow: string;
  x: number;
  y: number;
}

export interface ChapterProgress {
  direction: OpenWorldDirection;
  title: string;
  subjectLabel: string;
  color: string;
  bossName: string;
  bossId: string;
  goblinsDefeated: number;
  totalGoblins: number;
  bossDefeated: boolean;
  storylineText: string;
}

export interface ActiveEncounter {
  sourceKind: InteractableKind;
  sourceId: string;
  direction: OpenWorldDirection;
  title: string;
  subtitle: string;
  storyBeat?: string;
  question: GeneratedRunQuestion;
  goblinId?: string;
  monsterId?: string;
  bossHp?: number;
  bossMaxHp?: number;
  currentDamage?: number;
}

export interface WorldFxEvent {
  seq: number;
  kind: "tree" | "rock" | "shrine" | "goblin" | "hit" | "defeat" | "hurt";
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
  treesPulled: number;
  rocksCleared: number;
  goblinsDefeated: number;
  totalGoblins: number;
  monstersDefeated: number;
  totalMonsters: number;
  correctAnswers: number;
  correctStreak: number;
  attackDamage: number;
  activeChapter: ChapterProgress;
  chapters: ChapterProgress[];
  questTarget: QuestTargetReading | null;
  nearestPrompt: string | null;
  compass: CompassReading[];
  nearestMonster: CompassReading | null;
  encounter: ActiveEncounter | null;
  lastMessage: string;
  fxEvent: WorldFxEvent | null;
  victory: boolean;
}
