import { isSupabaseConfigured } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";
import { assertBossAdminAccess, assertBossSelectAccess } from "./auth";
import {
  fetchBossCharacterById,
  fetchBossFormDependencies,
  listBossCharacters,
  type BossCharacterRecord,
} from "./db";
import { ALL_DEFAULT_BOSSES } from "./registry";

export async function getAdminBossCharacters(
  role: UserRole | null
): Promise<BossCharacterRecord[]> {
  assertBossAdminAccess(role);
  if (!isSupabaseConfigured()) {
    return ALL_DEFAULT_BOSSES.map((b) => ({
      id: b.slug,
      slug: b.slug,
      name: b.name,
      description: b.description,
      subject_id: null,
      game_map_id: null,
      portrait_asset: b.portraitPath,
      gameplay_asset: b.gameplayTexturePath,
      visual_effect_type: b.visualEffectType,
      default_visual_health: b.defaultVisualHealth,
      is_active: b.isActive,
      created_at: new Date().toISOString(),
    }));
  }
  return listBossCharacters(false);
}

export async function getAdminBossCharacterDetail(
  role: UserRole | null,
  id: string
): Promise<BossCharacterRecord> {
  assertBossAdminAccess(role);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }
  const boss = await fetchBossCharacterById(id);
  if (!boss) {
    throw new AppError("NOT_FOUND", "Boss character not found.");
  }
  return boss;
}

export async function getAvailableBossesForAssessmentConfig(
  role: UserRole | null
): Promise<BossCharacterRecord[]> {
  assertBossSelectAccess(role);
  if (!isSupabaseConfigured()) {
    return [];
  }
  return listBossCharacters(true);
}

export async function getBossEditorOptions(role: UserRole | null) {
  assertBossAdminAccess(role);
  if (!isSupabaseConfigured()) {
    return { subjects: [], gameWorlds: [] };
  }
  return fetchBossFormDependencies();
}
