import { isSupabaseConfigured } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";
import {
  computeLevelFromXp,
  getConfiguredLevelThresholds,
} from "@/modules/gamification/service";
import { getCharacterDefinition } from "@/modules/characters/registry";
import { getAuthorizedStudentSelectedCharacter } from "@/modules/characters/service";
import { getWorldQuestsRuntime } from "@/modules/quest-engine/service";
import {
  assertStudentAccess,
  assertStudentWorldAuthorized,
} from "@/modules/student/auth";
import {
  fetchStudentEnrollmentContext,
  fetchStudentWorldRaw,
  fetchStudentXpAndRecentProgress,
} from "@/modules/student/db";
import { assertGameWorldAccess } from "./auth";
import { listGameMaps, type GameMapRecord } from "./db";
import type { AuthorizedGameWorldPayload } from "./types";

const DEFAULT_STARTER_MAP: GameMapRecord = {
  id: "starter-meadow",
  slug: "starter-meadow",
  title: "Starter Meadow",
  tiled_map_path: "/maps/starter-meadow.json",
  spawn_x: 3,
  spawn_y: 8,
};

export async function getActiveGameMap(
  role: UserRole | null
): Promise<GameMapRecord> {
  assertGameWorldAccess(role);
  if (!isSupabaseConfigured()) {
    return DEFAULT_STARTER_MAP;
  }

  const maps = await listGameMaps();
  return maps[0] ?? DEFAULT_STARTER_MAP;
}

export async function getAuthorizedGameWorldPayload(
  studentId: string,
  role: UserRole | null,
  worldId: string
): Promise<AuthorizedGameWorldPayload> {
  assertStudentAccess(role);

  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  const [world, context, xpData] = await Promise.all([
    fetchStudentWorldRaw(worldId),
    fetchStudentEnrollmentContext(studentId),
    fetchStudentXpAndRecentProgress(studentId),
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

  const [quests, thresholds, selectedCharacterRecord] = await Promise.all([
    getWorldQuestsRuntime(studentId, role, world.id),
    getConfiguredLevelThresholds(),
    getAuthorizedStudentSelectedCharacter(studentId, role),
  ]);
  const levelInfo = computeLevelFromXp(xpData.totalXp, thresholds);
  const subj = world.subject as unknown as { name?: string } | null;

  return {
    playerId: studentId,
    worldId: world.id,
    worldTitle: world.title,
    subjectName: subj?.name ?? "General Exploration",
    tiledMapPath: world.tiled_map_path,
    spawnX: world.spawn_x * 32,
    spawnY: world.spawn_y * 32,
    studentXp: xpData.totalXp,
    studentLevel: levelInfo.level,
    selectedCharacter:
      selectedCharacterRecord ?? getCharacterDefinition("swordsman"),
    quests,
  };
}
