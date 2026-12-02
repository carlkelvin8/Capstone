import { isSupabaseConfigured } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";
import {
  assertCharacterSelectionReadAccess,
  assertCharacterSwitchAllowed,
  assertStudentCharacterMutationAccess,
} from "./auth";
import {
  checkStudentHasInProgressAssessment,
  fetchPlayableCharacterByIdOrSlug,
  fetchStudentSelectedCharacterRecord,
  listActivePlayableCharacters,
  upsertStudentCharacterSelection,
  type StoredCharacterRecord,
} from "./db";
import { ALL_PLAYABLE_CHARACTERS, getCharacterDefinition } from "./registry";
import { selectCharacterSchema, type SelectCharacterInput } from "./schemas";

export interface CharacterSelectionPageData {
  characters: StoredCharacterRecord[];
  selectedCharacter: StoredCharacterRecord | null;
  hasActiveAssessmentSession: boolean;
}

export async function getCharacterSelectionPageData(
  studentId: string,
  role: UserRole | null
): Promise<CharacterSelectionPageData> {
  assertCharacterSelectionReadAccess(role, studentId, studentId);

  if (!isSupabaseConfigured()) {
    return {
      characters: ALL_PLAYABLE_CHARACTERS.map((c) => ({ ...c, dbId: c.slug })),
      selectedCharacter: null,
      hasActiveAssessmentSession: false,
    };
  }

  const [characters, selectedCharacter, hasActiveAssessmentSession] =
    await Promise.all([
      listActivePlayableCharacters(),
      fetchStudentSelectedCharacterRecord(studentId),
      checkStudentHasInProgressAssessment(studentId),
    ]);

  return {
    characters,
    selectedCharacter,
    hasActiveAssessmentSession,
  };
}

export async function getAuthorizedStudentSelectedCharacter(
  studentId: string,
  role: UserRole | null
): Promise<StoredCharacterRecord | null> {
  assertCharacterSelectionReadAccess(role, studentId, studentId);
  if (!isSupabaseConfigured()) {
    const def = getCharacterDefinition("swordsman");
    return { ...def, dbId: def.slug };
  }
  return fetchStudentSelectedCharacterRecord(studentId);
}

export async function selectStudentCharacter(
  actorId: string,
  actorRole: UserRole | null,
  targetStudentId: string,
  rawInput: SelectCharacterInput
): Promise<StoredCharacterRecord> {
  assertStudentCharacterMutationAccess(actorRole, actorId, targetStudentId);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  const input = selectCharacterSchema.parse(rawInput);

  const hasActive = await checkStudentHasInProgressAssessment(targetStudentId);
  assertCharacterSwitchAllowed(hasActive);

  const character = await fetchPlayableCharacterByIdOrSlug(input.characterId);
  if (!character || !character.isActive) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Selected character is invalid or currently unavailable."
    );
  }

  await upsertStudentCharacterSelection(targetStudentId, character.dbId);
  return character;
}
