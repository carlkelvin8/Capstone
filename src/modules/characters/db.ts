import { AppError } from "@/shared/errors/app-error";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import {
  ALL_PLAYABLE_CHARACTERS,
  getCharacterDefinition,
  type PlayableCharacterDefinition,
} from "./registry";

export interface PlayableCharacterDbRow {
  id: string;
  slug: string;
  name: string;
  theme: string;
  description: string;
  portrait_asset: string;
  gameplay_asset: string;
  display_scale: number;
  collision_width: number;
  collision_height: number;
  is_active: boolean;
}

export interface StoredCharacterRecord extends PlayableCharacterDefinition {
  dbId: string;
}

function mapDbRowToDefinition(
  row: PlayableCharacterDbRow
): StoredCharacterRecord {
  const base = getCharacterDefinition(row.slug);
  return {
    ...base,
    dbId: row.id,
    id: row.id,
    name: row.name,
    theme: row.theme || base.theme,
    description: row.description,
    portraitPath: row.portrait_asset || base.portraitPath,
    gameplayTexturePath: row.gameplay_asset || base.gameplayTexturePath,
    displayScale: Number(row.display_scale) || base.displayScale,
    collision: {
      width: row.collision_width || base.collision.width,
      height: row.collision_height || base.collision.height,
    },
    isActive: row.is_active,
  };
}

export async function listActivePlayableCharacters(): Promise<
  StoredCharacterRecord[]
> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("playable_characters")
    .select(
      "id, slug, name, theme, description, portrait_asset, gameplay_asset, display_scale, collision_width, collision_height, is_active"
    )
    .eq("is_active", true)
    .order("created_at", { ascending: true });

  if (error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to load playable characters."
    );
  }

  if (!data || data.length === 0) {
    return ALL_PLAYABLE_CHARACTERS.map((c) => ({ ...c, dbId: c.slug }));
  }

  return (data as PlayableCharacterDbRow[]).map(mapDbRowToDefinition);
}

export async function fetchPlayableCharacterByIdOrSlug(
  idOrSlug: string
): Promise<StoredCharacterRecord | null> {
  const supabase = await createSupabaseServerClient();
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      idOrSlug
    );
  const query = supabase
    .from("playable_characters")
    .select(
      "id, slug, name, theme, description, portrait_asset, gameplay_asset, display_scale, collision_width, collision_height, is_active"
    );

  const { data, error } = isUuid
    ? await query.eq("id", idOrSlug).maybeSingle()
    : await query.eq("slug", idOrSlug).maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to look up character.");
  }

  return data ? mapDbRowToDefinition(data as PlayableCharacterDbRow) : null;
}

export async function fetchStudentSelectedCharacterRecord(
  studentId: string
): Promise<StoredCharacterRecord | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("student_character_selections")
    .select(
      "character_id, character:playable_characters(id, slug, name, theme, description, portrait_asset, gameplay_asset, display_scale, collision_width, collision_height, is_active)"
    )
    .eq("student_id", studentId)
    .maybeSingle();

  if (error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to load selected character."
    );
  }

  if (!data?.character) return null;
  return mapDbRowToDefinition(
    data.character as unknown as PlayableCharacterDbRow
  );
}

export async function checkStudentHasInProgressAssessment(
  studentId: string
): Promise<boolean> {
  const client = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createSupabaseAdminClient()
    : await createSupabaseServerClient();

  const { count, error } = await client
    .from("assessment_sessions")
    .select("id", { count: "exact", head: true })
    .eq("student_id", studentId)
    .eq("status", "in_progress");

  if (error) return false;
  return (count ?? 0) > 0;
}

export async function upsertStudentCharacterSelection(
  studentId: string,
  characterDbId: string
): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const nowIso = new Date().toISOString();

  const { error } = await supabase
    .from("student_character_selections")
    .upsert(
      {
        student_id: studentId,
        character_id: characterDbId,
        updated_at: nowIso,
      },
      { onConflict: "student_id" }
    );

  if (error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to save character selection."
    );
  }
}
