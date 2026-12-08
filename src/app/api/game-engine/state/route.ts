import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSqliteMode, isSupabaseConfigured } from "@/shared/config/env";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import { saveSqliteGameWorldState } from "@/shared/sqlite/game-world-state";
import { getCurrentSession } from "@/modules/authentication/auth";
import { assertStudentWorldAuthorized } from "@/modules/student/auth";
import {
  fetchStudentEnrollmentContext,
  fetchStudentWorldRaw,
} from "@/modules/student/db";

const worldIdSchema = z.string().uuid();

const saveStateSchema = z.object({
  worldId: z.string().uuid(),
  playerX: z.number().int().min(0).max(10000),
  playerY: z.number().int().min(0).max(10000),
  activeQuestId: z.string().uuid().nullable().optional(),
});

async function verifyStudentWorldAccessIfApplicable(
  userId: string,
  role: string,
  worldId: string
): Promise<boolean> {
  if (role !== "student") {
    return role === "teacher" || role === "admin";
  }

  const [world, enrollCtx] = await Promise.all([
    fetchStudentWorldRaw(worldId),
    fetchStudentEnrollmentContext(userId),
  ]);
  if (!world) return false;

  try {
    assertStudentWorldAuthorized({
      worldIsActive: world.is_active,
      worldSubjectId: world.subject_id,
      enrolledSubjectIds: enrollCtx.enrolledSubjectIds,
      assignedWorldIds: new Set(),
      worldId: world.id,
    });
    return true;
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json({ error: "Service unavailable" }, { status: 503 });
    }
    return NextResponse.json({ state: null });
  }

  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rawWorldId = request.nextUrl.searchParams.get("worldId");
  const worldIdParsed = worldIdSchema.safeParse(rawWorldId);
  if (!worldIdParsed.success) {
    return NextResponse.json(
      { error: "Valid worldId UUID is required" },
      { status: 400 }
    );
  }

  const authorized = await verifyStudentWorldAccessIfApplicable(
    session.userId,
    session.profile.role,
    worldIdParsed.data
  );
  if (!authorized) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("student_world_states")
    .select("player_x, player_y, active_quest_id, updated_at")
    .eq("student_id", session.userId)
    .eq("world_id", worldIdParsed.data)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }

  return NextResponse.json({ state: data ?? null });
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json({ error: "Service unavailable" }, { status: 503 });
    }
    return NextResponse.json({ ok: true, persisted: false });
  }

  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Malformed JSON body" }, { status: 400 });
  }

  const parsed = saveStateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid state payload" }, { status: 400 });
  }

  if (isSqliteMode()) {
    const { worldId, playerX, playerY, activeQuestId } = parsed.data;
    try {
      const result = saveSqliteGameWorldState(
        session.userId, session.profile.role, worldId, playerX, playerY, activeQuestId ?? null,
      );
      if (result === "forbidden") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      if (result === "invalid-quest") return NextResponse.json({ error: "Invalid state payload" }, { status: 400 });
      return NextResponse.json({ ok: true, persisted: true });
    } catch {
      return NextResponse.json({ error: "Failed to save state" }, { status: 500 });
    }
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("save_game_world_state", {
    p_world_id: parsed.data.worldId,
    p_player_x: parsed.data.playerX,
    p_player_y: parsed.data.playerY,
    p_active_quest_id: parsed.data.activeQuestId ?? null,
  });
  if (error?.code === "22023") {
    return NextResponse.json({ error: "Invalid state payload" }, { status: 400 });
  }
  if (error?.code === "PGRST202" || error?.code === "42883") {
    const authorized = await verifyStudentWorldAccessIfApplicable(
      session.userId,
      session.profile.role,
      parsed.data.worldId
    );
    if (!authorized) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { error: upsertError } = await supabase
      .from("student_world_states")
      .upsert(
        {
          student_id: session.userId,
          world_id: parsed.data.worldId,
          player_x: parsed.data.playerX,
          player_y: parsed.data.playerY,
          active_quest_id: parsed.data.activeQuestId ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "student_id,world_id" }
      );
    if (upsertError) {
      return NextResponse.json({ error: "Failed to save state" }, { status: 500 });
    }
    return NextResponse.json({ ok: true, persisted: true });
  }
  if (error) return NextResponse.json({ error: "Failed to save state" }, { status: 500 });
  if (data !== true) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return NextResponse.json({ ok: true, persisted: true });
}
