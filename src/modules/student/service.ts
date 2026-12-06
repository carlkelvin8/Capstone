import { isSupabaseConfigured } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";
import {
  computeLevelFromXp,
  getConfiguredLevelThresholds,
} from "@/modules/gamification/service";
import type { StoredCharacterRecord } from "@/modules/characters/db";
import { getAuthorizedStudentSelectedCharacter } from "@/modules/characters/service";
import { assertStudentAccess, assertStudentWorldAuthorized } from "./auth";
import {
  fetchAuthorizedStudentWorlds,
  fetchStudentAchievementsList,
  fetchStudentAssessmentHistory,
  countStudentAssessmentHistory,
  type StudentAssessmentHistoryPage,
  fetchStudentEnrollmentContext,
  fetchStudentWorldRaw,
  fetchStudentXpAndRecentProgress,
  fetchWorldUnitsAndQuests,
  type StudentBadgeAchievementItem,
  type StudentRecentProgressItem,
  type StudentWorldQuestItem,
  type StudentWorldSummary,
  type StudentWorldUnitItem,
} from "./db";

export interface StudentHomeDashboardData {
  totalXp: number;
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  continueHref: string;
  selectedCharacter: StoredCharacterRecord | null;
  worlds: StudentWorldSummary[];
  recentProgress: StudentRecentProgressItem[];
}

export async function getStudentHomeDashboard(
  studentId: string,
  role: UserRole | null
): Promise<StudentHomeDashboardData> {
  assertStudentAccess(role);
  if (!isSupabaseConfigured()) {
    const levelInfo = computeLevelFromXp(0);
    return {
      totalXp: 0,
      ...levelInfo,
      continueHref: "/student/worlds",
      selectedCharacter: null,
      worlds: [],
      recentProgress: [],
    };
  }

  const [xpData, worlds, thresholds, selectedCharacter] = await Promise.all([
    fetchStudentXpAndRecentProgress(studentId),
    fetchAuthorizedStudentWorlds(studentId),
    getConfiguredLevelThresholds(),
    getAuthorizedStudentSelectedCharacter(studentId, role),
  ]);

  const levelInfo = computeLevelFromXp(xpData.totalXp, thresholds);
  const targetWorldId = xpData.continueWorldId ?? worlds[0]?.id ?? null;

  return {
    totalXp: xpData.totalXp,
    ...levelInfo,
    continueHref: targetWorldId
      ? `/student/play/${targetWorldId}`
      : "/student/worlds",
    selectedCharacter,
    worlds,
    recentProgress: xpData.recentProgress,
  };
}

export async function getStudentWorldsList(
  studentId: string,
  role: UserRole | null
): Promise<StudentWorldSummary[]> {
  assertStudentAccess(role);
  if (!isSupabaseConfigured()) return [];
  return fetchAuthorizedStudentWorlds(studentId);
}

export async function getAuthorizedStudentWorldDetail(
  studentId: string,
  role: UserRole | null,
  worldId: string
): Promise<{
  world: {
    id: string;
    title: string;
    description: string | null;
    subjectName: string;
    tiledMapPath: string;
  };
  units: StudentWorldUnitItem[];
  quests: StudentWorldQuestItem[];
}> {
  assertStudentAccess(role);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  const [world, context] = await Promise.all([
    fetchStudentWorldRaw(worldId),
    fetchStudentEnrollmentContext(studentId),
  ]);

  if (!world) {
    throw new AppError("NOT_FOUND", "Learning world not found.");
  }

  assertStudentWorldAuthorized({
    worldIsActive: world.is_active,
    worldSubjectId: world.subject_id,
    enrolledSubjectIds: context.enrolledSubjectIds,
    assignedWorldIds: new Set(),
    worldId: world.id,
  });

  const { units, quests } = await fetchWorldUnitsAndQuests(
    studentId,
    world.id,
    world.subject_id ?? null
  );
  const subj = world.subject as unknown as { name?: string } | null;

  return {
    world: {
      id: world.id,
      title: world.title,
      description: world.description,
      subjectName: subj?.name ?? "General Exploration",
      tiledMapPath: world.tiled_map_path,
    },
    units,
    quests,
  };
}

export async function getStudentProgressOverview(
  studentId: string,
  role: UserRole | null
) {
  assertStudentAccess(role);
  if (!isSupabaseConfigured()) {
    return {
      totalXp: 0,
      ...computeLevelFromXp(0),
      worlds: [],
      recentProgress: [],
      assessmentsCount: 0,
      achievementsCount: 0,
    };
  }

  const [xpData, worlds, assessmentsCount, achievements, thresholds] =
    await Promise.all([
      fetchStudentXpAndRecentProgress(studentId),
      fetchAuthorizedStudentWorlds(studentId),
      countStudentAssessmentHistory(studentId),
      fetchStudentAchievementsList(studentId),
      getConfiguredLevelThresholds(),
    ]);

  return {
    totalXp: xpData.totalXp,
    ...computeLevelFromXp(xpData.totalXp, thresholds),
    worlds,
    recentProgress: xpData.recentProgress,
    assessmentsCount,
    achievementsCount: achievements.length,
  };
}

export async function getStudentAssessmentHistoryList(
  studentId: string,
  role: UserRole | null,
  rawCursor?: unknown
): Promise<StudentAssessmentHistoryPage> {
  assertStudentAccess(role);
  if (!isSupabaseConfigured()) return { rows: [], totalCount: 0, nextCursor: null };
  if (rawCursor !== undefined && (typeof rawCursor !== "string" || rawCursor.length > 256)) {
    throw new AppError("VALIDATION_ERROR", "The assessment history cursor is invalid. Restart from the first page.");
  }
  return fetchStudentAssessmentHistory(studentId, rawCursor);
}

export async function getStudentAchievementsPageData(
  studentId: string,
  role: UserRole | null
): Promise<StudentBadgeAchievementItem[]> {
  assertStudentAccess(role);
  if (!isSupabaseConfigured()) return [];
  return fetchStudentAchievementsList(studentId);
}
