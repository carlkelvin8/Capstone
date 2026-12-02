import {
  getCharacterDefinition,
  type PlayableCharacterDefinition,
} from "@/modules/characters/registry";
import {
  resolveBossDefinition,
  type BossCharacterDefinition,
} from "@/modules/bosses/registry";

export interface BossBattlePresentationConfig {
  character: PlayableCharacterDefinition;
  boss: BossCharacterDefinition;
  bossName: string;
  bossMaxHp: number;
  studentMaxHp: number;
  passingScore: number;
  subjectLabel: string;
}

export interface BattleVisualSnapshot {
  bossHp: number;
  bossMaxHp: number;
  studentHp: number;
  studentMaxHp: number;
  bossDefeatedVisual: boolean;
  academicPassed: boolean;
}

export function buildBossBattlePresentationConfig(input: {
  characterSlug?: string | null;
  bossSlug?: string | null;
  bossName?: string | null;
  bossMaxHp?: number | null;
  studentMaxHp?: number | null;
  passingScore?: number | null;
  subjectLabel?: string | null;
}): BossBattlePresentationConfig {
  const character = getCharacterDefinition(input.characterSlug);
  const boss = resolveBossDefinition(input.bossSlug);

  return {
    character,
    boss,
    bossName: input.bossName?.trim() || boss.name,
    bossMaxHp:
      input.bossMaxHp && input.bossMaxHp > 0
        ? input.bossMaxHp
        : boss.defaultVisualHealth,
    studentMaxHp:
      input.studentMaxHp && input.studentMaxHp > 0 ? input.studentMaxHp : 100,
    passingScore: input.passingScore ?? 70,
    subjectLabel: input.subjectLabel?.trim() || boss.defaultSubjectTheme,
  };
}

/**
 * Computes visual-only HP feedback from verified server assessment results.
 * Academic pass/fail ALWAYS stays governed by scorePercent >= passingScore.
 */
export function evaluateBattleVisualOutcome(input: {
  bossHp: number;
  bossMaxHp: number;
  studentHp: number;
  studentMaxHp: number;
  scorePercent: number;
  passingScore: number;
}): BattleVisualSnapshot {
  const clampedBossHp = Math.max(0, Math.min(input.bossMaxHp, input.bossHp));
  const clampedStudentHp = Math.max(
    0,
    Math.min(input.studentMaxHp, input.studentHp)
  );
  const academicPassed = input.scorePercent >= input.passingScore;

  return {
    bossHp: clampedBossHp,
    bossMaxHp: input.bossMaxHp,
    studentHp: clampedStudentHp,
    studentMaxHp: input.studentMaxHp,
    bossDefeatedVisual: clampedBossHp === 0 || academicPassed,
    academicPassed,
  };
}
