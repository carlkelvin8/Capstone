import { randomUUID } from "node:crypto";
import type { UserRole } from "@/shared/supabase/types";
import { getSqliteDb } from "./schema-and-seed";

export function saveSqliteGameWorldState(
  userId: string,
  role: UserRole,
  worldId: string,
  playerX: number,
  playerY: number,
  activeQuestId: string | null,
): "saved" | "forbidden" | "invalid-quest" {
  const db = getSqliteDb();
  const world = db.prepare(`
    select w.id from game_maps w
    where w.id = ? and (? in ('teacher', 'admin') or (
      w.is_active and (w.subject_id is null or exists (
        select 1 from classroom_enrollments e
        join classrooms c on c.id = e.classroom_id
        where e.student_id = ? and not c.is_archived and c.subject_id = w.subject_id
      ))
    ))
  `).get(worldId, role, userId);
  if (!world) return "forbidden";

  if (activeQuestId && !db.prepare("select id from quests where id = ? and game_map_id = ?").get(activeQuestId, worldId)) {
    return "invalid-quest";
  }

  db.prepare(`
    insert into student_world_states (id, student_id, world_id, player_x, player_y, active_quest_id, updated_at)
    values (?, ?, ?, ?, ?, ?, ?)
    on conflict (student_id, world_id) do update
    set player_x = excluded.player_x, player_y = excluded.player_y,
        active_quest_id = excluded.active_quest_id, updated_at = excluded.updated_at
    where student_world_states.player_x is not excluded.player_x
       or student_world_states.player_y is not excluded.player_y
       or student_world_states.active_quest_id is not excluded.active_quest_id
  `).run(randomUUID(), userId, worldId, playerX, playerY, activeQuestId, new Date().toISOString());
  return "saved";
}
