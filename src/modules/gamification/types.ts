export type RewardSourceType = "quest" | "mini_game" | "assessment" | "milestone";

export type BadgeTriggerType =
  | "xp_threshold"
  | "quests_completed"
  | "assessments_passed"
  | "challenges_completed"
  | "manual_quest";

export interface GamificationLimits {
  maxQuestXp: number;
  maxMiniGameXp: number;
  maxAssessmentXp: number;
  maxMilestoneXp: number;
}

export interface LevelThresholdRecord {
  level: number;
  title: string;
  minXp: number;
}

export interface ConfigurableBadgeRecord {
  id: string;
  code: string;
  name: string;
  description: string;
  xpThreshold: number;
  triggerType: BadgeTriggerType;
  triggerThreshold: number;
  isActive: boolean;
}

export interface XpLedgerTransactionRecord {
  id: string;
  studentId: string;
  sourceType: RewardSourceType;
  sourceId: string | null;
  xpDelta: number;
  reason: string;
  createdAt: string;
}

export interface EarnedBadgeItem {
  id: string;
  badgeId: string;
  code: string;
  name: string;
  description: string;
  awardedAt: string;
}

export interface GamificationRewardResult {
  xpAwarded: number;
  duplicatePrevented: boolean;
  totalXp: number;
  level: number;
  awardedBadgeIds: string[];
}

export interface StudentGamificationProfile {
  totalXp: number;
  level: number;
  levelTitle: string;
  xpIntoLevel: number;
  xpForNextLevel: number;
  earnedBadges: EarnedBadgeItem[];
  availableBadges: ConfigurableBadgeRecord[];
  transactions: XpLedgerTransactionRecord[];
}
