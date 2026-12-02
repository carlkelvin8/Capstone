import { isSupabaseConfigured } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";
import { withPerKeyLock } from "@/modules/quest-engine/state-machine";
import {
  assertGamificationAdminAccess,
  assertRewardsReadAccess,
  assertXpAwardAccess,
} from "./auth";
import {
  executeGrantVerifiedRewardRpc,
  fetchAllConfigurableBadges,
  fetchGamificationLimits,
  fetchLevelThresholds,
  fetchStudentEarnedBadgesDetailed,
  fetchStudentVerifiedTotalXp,
  fetchStudentXpLedgerTransactions,
  listStudentBadges,
  upsertConfigurableBadgeRow,
  upsertGamificationLimitsRow,
  upsertLevelThresholdRow,
  type StudentBadgeRecord,
} from "./db";
import {
  computeLevelFromXp,
  DEFAULT_GAMIFICATION_LIMITS,
  DEFAULT_LEVEL_THRESHOLDS,
  evaluateEligibleBadgeIds,
  validateRewardWithinAdminLimit,
} from "./rules";
import {
  awardXpSchema,
  badgeConfigSchema,
  gamificationLimitsSchema,
  levelThresholdSchema,
  type AwardXpInput,
  type BadgeConfigInput,
  type GamificationLimitsInput,
  type LevelThresholdInput,
} from "./schemas";
import type {
  ConfigurableBadgeRecord,
  GamificationLimits,
  GamificationRewardResult,
  LevelThresholdRecord,
  RewardSourceType,
  StudentGamificationProfile,
} from "./types";

export { computeLevelFromXp, evaluateEligibleBadgeIds, validateRewardWithinAdminLimit };

export async function getStudentBadges(
  studentId: string,
  role: UserRole | null,
  actorId?: string
): Promise<StudentBadgeRecord[]> {
  assertRewardsReadAccess(role, actorId, studentId);
  if (!isSupabaseConfigured()) {
    return [];
  }
  return listStudentBadges(studentId);
}

export async function getAuthorizedGamificationLimits(): Promise<GamificationLimits> {
  if (!isSupabaseConfigured()) {
    return DEFAULT_GAMIFICATION_LIMITS;
  }
  try {
    return await fetchGamificationLimits();
  } catch {
    return DEFAULT_GAMIFICATION_LIMITS;
  }
}

export async function getConfiguredLevelThresholds(): Promise<
  LevelThresholdRecord[]
> {
  if (!isSupabaseConfigured()) {
    return DEFAULT_LEVEL_THRESHOLDS;
  }
  try {
    return await fetchLevelThresholds();
  } catch {
    return DEFAULT_LEVEL_THRESHOLDS;
  }
}

export async function assertTeacherRewardWithinLimit(
  role: UserRole | null,
  sourceType: RewardSourceType,
  xpAmount: number
): Promise<void> {
  assertXpAwardAccess(role);
  const limits = await getAuthorizedGamificationLimits();
  validateRewardWithinAdminLimit({ sourceType, xpAmount, limits });
}

export async function processVerifiedRewardTransaction(params: {
  studentId: string;
  actorId: string;
  actorRole: UserRole | null;
  sourceType: RewardSourceType;
  sourceId: string | null;
  idempotencyKey?: string | null;
  xpOverride?: number | null;
  reason?: string;
  directBadgeId?: string | null;
}): Promise<GamificationRewardResult> {
  if (!params.actorRole) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  if (params.sourceType === "milestone") {
    assertXpAwardAccess(params.actorRole);
  } else if (
    params.actorRole === "student" &&
    params.actorId !== params.studentId
  ) {
    throw new AppError(
      "FORBIDDEN",
      "Cannot process learning rewards on behalf of another student."
    );
  }

  return withPerKeyLock(`gamification:${params.studentId}`, async () => {
    const key =
      params.idempotencyKey ??
      (params.sourceId ? `${params.sourceType}:${params.sourceId}` : null);

    return executeGrantVerifiedRewardRpc({
      studentId: params.studentId,
      sourceType: params.sourceType,
      sourceId: params.sourceId,
      idempotencyKey: key,
      xpOverride: params.xpOverride ?? null,
      reason: params.reason ?? "",
      directBadgeId: params.directBadgeId ?? null,
    });
  });
}

export async function grantVerifiedMilestoneReward(
  actorId: string,
  actorRole: UserRole | null,
  rawInput: AwardXpInput
): Promise<GamificationRewardResult> {
  assertXpAwardAccess(actorRole);
  const parsed = awardXpSchema.parse(rawInput);

  const limits = await getAuthorizedGamificationLimits();
  validateRewardWithinAdminLimit({
    sourceType: parsed.sourceType,
    xpAmount: parsed.xpDelta,
    limits,
  });

  return processVerifiedRewardTransaction({
    studentId: parsed.studentId,
    actorId,
    actorRole,
    sourceType: parsed.sourceType,
    sourceId: parsed.sourceId ?? null,
    idempotencyKey: parsed.idempotencyKey,
    xpOverride: parsed.xpDelta,
    reason: parsed.reason,
  });
}

export async function getStudentGamificationProfile(
  studentId: string,
  actorId: string,
  actorRole: UserRole | null
): Promise<StudentGamificationProfile> {
  assertRewardsReadAccess(actorRole, actorId, studentId);
  if (!isSupabaseConfigured()) {
    const levelInfo = computeLevelFromXp(0, DEFAULT_LEVEL_THRESHOLDS);
    return {
      totalXp: 0,
      level: levelInfo.level,
      levelTitle: levelInfo.levelTitle ?? "Curious Novice",
      xpIntoLevel: levelInfo.xpIntoLevel,
      xpForNextLevel: levelInfo.xpForNextLevel,
      earnedBadges: [],
      availableBadges: [],
      transactions: [],
    };
  }

  const [totalXp, thresholds, earnedBadges, allBadges, transactions] =
    await Promise.all([
      fetchStudentVerifiedTotalXp(studentId),
      fetchLevelThresholds(),
      fetchStudentEarnedBadgesDetailed(studentId),
      fetchAllConfigurableBadges(),
      fetchStudentXpLedgerTransactions(studentId),
    ]);

  const levelInfo = computeLevelFromXp(totalXp, thresholds);

  return {
    totalXp,
    level: levelInfo.level,
    levelTitle: levelInfo.levelTitle ?? `Level ${levelInfo.level}`,
    xpIntoLevel: levelInfo.xpIntoLevel,
    xpForNextLevel: levelInfo.xpForNextLevel,
    earnedBadges,
    availableBadges: allBadges.filter((b) => b.isActive),
    transactions,
  };
}

export async function getAdminGamificationConfig(
  actorRole: UserRole | null
): Promise<{
  limits: GamificationLimits;
  thresholds: LevelThresholdRecord[];
  badges: ConfigurableBadgeRecord[];
}> {
  assertGamificationAdminAccess(actorRole);
  if (!isSupabaseConfigured()) {
    return {
      limits: DEFAULT_GAMIFICATION_LIMITS,
      thresholds: DEFAULT_LEVEL_THRESHOLDS,
      badges: [],
    };
  }

  const [limits, thresholds, badges] = await Promise.all([
    fetchGamificationLimits(),
    fetchLevelThresholds(),
    fetchAllConfigurableBadges(),
  ]);

  return { limits, thresholds, badges };
}

export async function updateAdminGamificationLimits(
  actorId: string,
  actorRole: UserRole | null,
  rawInput: GamificationLimitsInput
): Promise<GamificationLimits> {
  assertGamificationAdminAccess(actorRole);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  const limits = gamificationLimitsSchema.parse(rawInput);
  await upsertGamificationLimitsRow({ limits, updatedBy: actorId });
  return limits;
}

export async function saveAdminLevelThreshold(
  actorRole: UserRole | null,
  rawInput: LevelThresholdInput
): Promise<LevelThresholdRecord> {
  assertGamificationAdminAccess(actorRole);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  const threshold = levelThresholdSchema.parse(rawInput);
  await upsertLevelThresholdRow(threshold);
  return threshold;
}

export async function saveAdminConfigurableBadge(
  actorRole: UserRole | null,
  rawInput: BadgeConfigInput
): Promise<void> {
  assertGamificationAdminAccess(actorRole);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  const badge = badgeConfigSchema.parse(rawInput);
  await upsertConfigurableBadgeRow(badge);
}
