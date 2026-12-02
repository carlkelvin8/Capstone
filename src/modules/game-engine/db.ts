import { AppError } from "@/shared/errors/app-error";
import { createSupabaseServerClient } from "@/shared/supabase/server";

export interface GameMapRecord {
  id: string;
  slug: string;
  title: string;
  tiled_map_path: string;
  spawn_x: number;
  spawn_y: number;
}

export async function listGameMaps(): Promise<GameMapRecord[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("game_maps")
    .select("id, slug, title, tiled_map_path, spawn_x, spawn_y")
    .order("title", { ascending: true });

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load game maps.", {
      cause: error.message,
    });
  }

  return (data ?? []) as GameMapRecord[];
}
