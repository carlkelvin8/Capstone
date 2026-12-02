import { AppError } from "@/shared/errors/app-error";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import type { MiniGameType } from "@/shared/supabase/types";
import { processVerifiedRewardTransaction } from "@/modules/gamification/service";

export interface MiniGameRecord {
  id: string;
  title: string;
  game_type: MiniGameType;
  lesson_id: string | null;
  instructions: string | null;
  passing_score: number;
  xp_reward: number;
  created_at: string;
}

export interface AuthoritativeMiniGameRow extends MiniGameRecord {
  config_json: Record<string, unknown>;
  created_by: string;
  status: string;
  version: number;
}

function getPrivilegedReader() {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return createSupabaseAdminClient();
  }
  return null;
}

export async function listMiniGames(): Promise<MiniGameRecord[]> {
  const admin = getPrivilegedReader();
  const client = admin ?? (await createSupabaseServerClient());
  const { data, error } = await client
    .from("mini_games")
    .select(
      "id, title, game_type, lesson_id, instructions, passing_score, xp_reward, created_at"
    )
    .eq("status", "published")
    .order("created_at", { ascending: false });

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load mini-games.");
  }

  return (data ?? []) as MiniGameRecord[];
}

export async function fetchAuthoritativeMiniGameById(
  id: string
): Promise<AuthoritativeMiniGameRow | null> {
  const admin = getPrivilegedReader();
  const client = admin ?? (await createSupabaseServerClient());
  const { data, error } = await client
    .from("mini_games")
    .select(
      "id, title, game_type, lesson_id, instructions, passing_score, xp_reward, config_json, created_by, status, version, created_at"
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load mini-game configuration.");
  }

  return data as AuthoritativeMiniGameRow | null;
}

export async function insertVerifiedMiniGameAttempt(params: {
  studentId: string;
  questId: string | null;
  miniGameId: string;
  version: number;
  answersJson: Record<string, unknown>;
  scorePercent: number;
  completed: boolean;
}): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("student_minigame_attempts").insert({
    student_id: params.studentId,
    quest_id: params.questId,
    mini_game_id: params.miniGameId,
    mini_game_version: params.version,
    answers_json: params.answersJson,
    score_percent: params.scorePercent,
    completed: params.completed,
  });

  if (error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to save mini-game attempt."
    );
  }
}

export async function awardStandaloneMiniGameXpIdempotent(params: {
  studentId: string;
  miniGameId: string;
  xpReward: number;
}): Promise<number> {
  if (params.xpReward <= 0) return 0;
  const admin = getPrivilegedReader();
  if (!admin) return 0;

  const res = await processVerifiedRewardTransaction({
    studentId: params.studentId,
    actorId: params.studentId,
    actorRole: "student",
    sourceType: "mini_game",
    sourceId: params.miniGameId,
    idempotencyKey: `mini_game:${params.miniGameId}`,
    reason: "Completed verified learning challenge",
  });

  return res.xpAwarded;
}
