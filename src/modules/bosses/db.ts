import { AppError } from "@/shared/errors/app-error";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import {
  ALL_DEFAULT_BOSSES,
  resolveBossDefinition,
  type BossVisualEffectType,
} from "./registry";

export interface BossCharacterRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  subject_id: string | null;
  game_map_id: string | null;
  portrait_asset: string;
  gameplay_asset: string;
  visual_effect_type: BossVisualEffectType;
  default_visual_health: number;
  is_active: boolean;
  created_at: string;
  subject?: { id: string; code: string; name: string } | null;
  game_map?: { id: string; title: string } | null;
}

function getReader() {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return createSupabaseAdminClient();
  }
  return null;
}

export async function listBossCharacters(onlyActive = false): Promise<
  BossCharacterRecord[]
> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("boss_characters")
    .select(
      "id, slug, name, description, subject_id, game_map_id, portrait_asset, gameplay_asset, visual_effect_type, default_visual_health, is_active, created_at, subject:subjects(id, code, name), game_map:game_maps(id, title)"
    )
    .order("name", { ascending: true });

  if (onlyActive) {
    query = query.eq("is_active", true);
  }

  const { data, error } = await query;
  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load boss characters.");
  }

  return (data ?? []) as unknown as BossCharacterRecord[];
}

export async function fetchBossCharacterById(
  id: string
): Promise<BossCharacterRecord | null> {
  const client = getReader() ?? (await createSupabaseServerClient());
  const { data, error } = await client
    .from("boss_characters")
    .select(
      "id, slug, name, description, subject_id, game_map_id, portrait_asset, gameplay_asset, visual_effect_type, default_visual_health, is_active, created_at, subject:subjects(id, code, name), game_map:game_maps(id, title)"
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load boss character.");
  }

  return data as unknown as BossCharacterRecord | null;
}

export async function fetchBossCharacterByIdOrSlug(
  idOrSlug: string
): Promise<BossCharacterRecord | null> {
  const client = getReader() ?? (await createSupabaseServerClient());
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      idOrSlug
    );
  const query = client
    .from("boss_characters")
    .select(
      "id, slug, name, description, subject_id, game_map_id, portrait_asset, gameplay_asset, visual_effect_type, default_visual_health, is_active, created_at"
    );

  const { data, error } = isUuid
    ? await query.eq("id", idOrSlug).maybeSingle()
    : await query.eq("slug", idOrSlug).maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to resolve boss character.");
  }

  if (data) {
    return data as unknown as BossCharacterRecord;
  }

  const fallback = ALL_DEFAULT_BOSSES.find((b) => b.slug === idOrSlug);
  if (!fallback) return null;
  const def = resolveBossDefinition(fallback.slug);
  return {
    id: def.slug,
    slug: def.slug,
    name: def.name,
    description: def.description,
    subject_id: null,
    game_map_id: null,
    portrait_asset: def.portraitPath,
    gameplay_asset: def.gameplayTexturePath,
    visual_effect_type: def.visualEffectType,
    default_visual_health: def.defaultVisualHealth,
    is_active: def.isActive,
    created_at: new Date().toISOString(),
  };
}

export async function fetchBossFormDependencies() {
  const supabase = await createSupabaseServerClient();
  const [subjectsRes, worldsRes] = await Promise.all([
    supabase
      .from("subjects")
      .select("id, code, name")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("game_maps")
      .select("id, title")
      .eq("is_active", true)
      .order("title", { ascending: true }),
  ]);

  return {
    subjects: subjectsRes.data ?? [],
    gameWorlds: worldsRes.data ?? [],
  };
}
