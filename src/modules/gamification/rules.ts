import { AppError } from "@/shared/errors/app-error";
import type {
  ConfigurableBadgeRecord,
  GamificationLimits,
  LevelThresholdRecord,
  RewardSourceType,
} from "./types";

export const DEFAULT_LEVEL_STEP_XP = 250;

export const DEFAULT_GAMIFICATION_LIMITS: GamificationLimits = {
  maxQuestXp: 500,
  maxMiniGameXp: 150,
  maxAssessmentXp: 250,
  maxMilestoneXp: 200,
};

export const DEFAULT_LEVEL_THRESHOLDS: LevelThresholdRecord[] = [
  { level: 1, title: "Curious Novice", minXp: 0 },
  { level: 2, title: "Apprentice Explorer", minXp: 250 },
  { level: 3, title: "Quest Seeker", minXp: 500 },
  { level: 4, title: "Knowledge Ranger", minXp: 800 },
  { level: 5, title: "Master Scholar", minXp: 1200 },
  { level: 6, title: "Grand Champion", minXp: 1700 },
];

export function computeLevelFromXp(
  totalXp: number,
  customThresholds?: LevelThresholdRecord[]
): {
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  levelTitle?: string;
} {
  const safeXp = Math.max(0, Math.floor(totalXp));

  if (!customThresholds || customThresholds.length === 0) {
    const level = Math.floor(safeXp / DEFAULT_LEVEL_STEP_XP) + 1;
    const xpIntoLevel = safeXp % DEFAULT_LEVEL_STEP_XP;
    return {
      level,
      xpIntoLevel,
      xpForNextLevel: DEFAULT_LEVEL_STEP_XP,
    };
  }

  const sorted = [...customThresholds].sort((a, b) => a.minXp - b.minXp);
  let active = sorted[0]!;
  let next: LevelThresholdRecord | null = sorted[1] ?? null;

  for (let i = 0; i < sorted.length; i++) {
    const row = sorted[i]!;
    if (row.minXp <= safeXp) {
      active = row;
      next = sorted[i + 1] ?? null;
    }
  }

  if (!next) {
    return {
      level: active.level,
      xpIntoLevel: safeXp - active.minXp,
      xpForNextLevel: Math.max(DEFAULT_LEVEL_STEP_XP, safeXp - active.minXp),
      levelTitle: active.title,
    };
  }

  return {
    level: active.level,
    xpIntoLevel: Math.max(0, safeXp - active.minXp),
    xpForNextLevel: Math.max(1, next.minXp - active.minXp),
    levelTitle: active.title,
  };
}

export function validateRewardWithinAdminLimit(params: {
  sourceType: RewardSourceType;
  xpAmount: number;
  limits: GamificationLimits;
}): void {
  const { sourceType, xpAmount, limits } = params;

  if (!Number.isInteger(xpAmount) || xpAmount < 0) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Reward XP must be a non-negative whole number."
    );
  }

  const limitByType: Record<RewardSourceType, { cap: number; label: string }> = {
    quest: { cap: limits.maxQuestXp, label: "Quest" },
    mini_game: { cap: limits.maxMiniGameXp, label: "Mini-Game Challenge" },
    assessment: { cap: limits.maxAssessmentXp, label: "Assessment" },
    milestone: { cap: limits.maxMilestoneXp, label: "Educational Milestone" },
  };

  const rule = limitByType[sourceType];
  if (xpAmount > rule.cap) {
    throw new AppError(
      "VALIDATION_ERROR",
      `${rule.label} XP reward (${xpAmount}) exceeds the administrator-approved limit of ${rule.cap} XP.`
    );
  }
}

export function evaluateEligibleBadgeIds(params: {
  totalXp: number;
  questsCompletedCount: number;
  assessmentsPassedCount: number;
  challengesCompletedCount: number;
  badges: ConfigurableBadgeRecord[];
  alreadyEarnedBadgeIds: ReadonlySet<string>;
  directBadgeId?: string | null;
}): string[] {
  const newlyEligible: string[] = [];

  for (const badge of params.badges) {
    if (!badge.isActive || params.alreadyEarnedBadgeIds.has(badge.id)) {
      continue;
    }

    if (params.directBadgeId && badge.id === params.directBadgeId) {
      newlyEligible.push(badge.id);
      continue;
    }

    const threshold = Math.max(badge.triggerThreshold, badge.xpThreshold);
    const qualified =
      (badge.triggerType === "xp_threshold" && params.totalXp >= threshold) ||
      (badge.triggerType === "quests_completed" &&
        params.questsCompletedCount >= badge.triggerThreshold) ||
      (badge.triggerType === "assessments_passed" &&
        params.assessmentsPassedCount >= badge.triggerThreshold) ||
      (badge.triggerType === "challenges_completed" &&
        params.challengesCompletedCount >= badge.triggerThreshold);

    if (qualified) {
      newlyEligible.push(badge.id);
    }
  }

  return newlyEligible;
}
