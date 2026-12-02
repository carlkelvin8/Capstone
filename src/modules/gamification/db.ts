import { AppError } from "@/shared/errors/app-error";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import {
  DEFAULT_GAMIFICATION_LIMITS,
  DEFAULT_LEVEL_THRESHOLDS,
} from "./rules";
import type {
  BadgeTriggerType,
  ConfigurableBadgeRecord,
  EarnedBadgeItem,
  GamificationLimits,
  GamificationRewardResult,
  LevelThresholdRecord,
  RewardSourceType,
  XpLedgerTransactionRecord,
} from "./types";

export interface StudentBadgeRecord {
  id: string;
  awarded_at: string;
  badge: {
    code: string;
    name: string;
    description: string;
  } | null;
}

function getPrivilegedClient() {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return createSupabaseAdminClient();
  }
  return null;
}

export async function listStudentBadges(
  studentId: string
): Promise<StudentBadgeRecord[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("student_badges")
    .select("id, awarded_at, badge:badges(code, name, description)")
    .eq("student_id", studentId)
    .order("awarded_at", { ascending: false });

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load earned badges.");
  }

  return (data ?? []) as unknown as StudentBadgeRecord[];
}

export async function fetchGamificationLimits(): Promise<GamificationLimits> {
  const client = getPrivilegedClient() ?? (await createSupabaseServerClient());
  const { data, error } = await client
    .from("gamification_settings")
    .select("max_quest_xp, max_mini_game_xp, max_assessment_xp, max_milestone_xp")
    .eq("id", 1)
    .maybeSingle();

  if (error || !data) {
    return DEFAULT_GAMIFICATION_LIMITS;
  }

  return {
    maxQuestXp: data.max_quest_xp ?? DEFAULT_GAMIFICATION_LIMITS.maxQuestXp,
    maxMiniGameXp:
      data.max_mini_game_xp ?? DEFAULT_GAMIFICATION_LIMITS.maxMiniGameXp,
    maxAssessmentXp:
      data.max_assessment_xp ?? DEFAULT_GAMIFICATION_LIMITS.maxAssessmentXp,
    maxMilestoneXp:
      data.max_milestone_xp ?? DEFAULT_GAMIFICATION_LIMITS.maxMilestoneXp,
  };
}

export async function fetchLevelThresholds(): Promise<LevelThresholdRecord[]> {
  const client = getPrivilegedClient() ?? (await createSupabaseServerClient());
  const { data, error } = await client
    .from("gamification_level_thresholds")
    .select("level, title, min_xp")
    .order("min_xp", { ascending: true });

  if (error || !data || data.length === 0) {
    return DEFAULT_LEVEL_THRESHOLDS;
  }

  return data.map((row) => ({
    level: row.level,
    title: row.title,
    minXp: row.min_xp,
  }));
}

export async function fetchAllConfigurableBadges(): Promise<
  ConfigurableBadgeRecord[]
> {
  const client = getPrivilegedClient() ?? (await createSupabaseServerClient());
  const { data, error } = await client
    .from("badges")
    .select(
      "id, code, name, description, xp_threshold, trigger_type, trigger_threshold, is_active"
    )
    .order("trigger_type", { ascending: true })
    .order("trigger_threshold", { ascending: true });

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load badge definitions.");
  }

  return (data ?? []).map((b) => ({
    id: b.id,
    code: b.code,
    name: b.name,
    description: b.description,
    xpThreshold: b.xp_threshold ?? 0,
    triggerType:
      (b.trigger_type as BadgeTriggerType | undefined) ?? "xp_threshold",
    triggerThreshold: b.trigger_threshold ?? b.xp_threshold ?? 0,
    isActive: b.is_active ?? true,
  }));
}

export async function fetchStudentEarnedBadgesDetailed(
  studentId: string
): Promise<EarnedBadgeItem[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("student_badges")
    .select("id, badge_id, awarded_at, badge:badges(code, name, description)")
    .eq("student_id", studentId)
    .order("awarded_at", { ascending: false });

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load student achievements.");
  }

  return (data ?? []).map((row) => {
    const badge = row.badge as unknown as {
      code?: string;
      name?: string;
      description?: string;
    } | null;
    return {
      id: row.id,
      badgeId: row.badge_id,
      code: badge?.code ?? "BADGE",
      name: badge?.name ?? "Achievement",
      description: badge?.description ?? "",
      awardedAt: row.awarded_at,
    };
  });
}

export async function fetchStudentXpLedgerTransactions(
  studentId: string,
  limit = 30
): Promise<XpLedgerTransactionRecord[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("student_xp_ledger")
    .select("id, student_id, source_type, source_id, xp_delta, reason, created_at")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load XP transaction ledger.");
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    studentId: row.student_id,
    sourceType: (row.source_type as RewardSourceType) ?? "quest",
    sourceId: row.source_id ?? null,
    xpDelta: row.xp_delta,
    reason: row.reason || "Verified learning reward",
    createdAt: row.created_at,
  }));
}

export async function fetchStudentVerifiedTotalXp(
  studentId: string
): Promise<number> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("student_xp_ledger")
    .select("xp_delta")
    .eq("student_id", studentId);

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to read verified XP total.");
  }

  return (data ?? []).reduce((sum, row) => sum + (row.xp_delta ?? 0), 0);
}

export async function executeGrantVerifiedRewardRpc(params: {
  studentId: string;
  sourceType: RewardSourceType;
  sourceId: string | null;
  idempotencyKey: string | null;
  xpOverride: number | null;
  reason: string;
  directBadgeId: string | null;
}): Promise<GamificationRewardResult> {
  const admin = getPrivilegedClient();
  const client = admin ?? (await createSupabaseServerClient());

  const { data, error } = await client.rpc("grant_verified_gamification_reward", {
    p_student_id: params.studentId,
    p_source_type: params.sourceType,
    p_source_id: params.sourceId,
    p_idempotency_key: params.idempotencyKey,
    p_xp_override: params.xpOverride,
    p_reason: params.reason,
    p_direct_badge_id: params.directBadgeId,
  });

  if (error) {
    const msg = error.message ?? "Reward transaction failed.";
    if (msg.includes("FORBIDDEN")) {
      throw new AppError("FORBIDDEN", msg.replace(/^.*FORBIDDEN:\s*/, ""));
    }
    if (msg.includes("NOT_FOUND")) {
      throw new AppError("NOT_FOUND", msg.replace(/^.*NOT_FOUND:\s*/, ""));
    }
    if (msg.includes("VALIDATION_ERROR")) {
      throw new AppError(
        "VALIDATION_ERROR",
        msg.replace(/^.*VALIDATION_ERROR:\s*/, "")
      );
    }
    if (msg.includes("IMMUTABLE_LEDGER")) {
      throw new AppError(
        "FORBIDDEN",
        msg.replace(/^.*IMMUTABLE_LEDGER:\s*/, "")
      );
    }
    throw new AppError("DATABASE_ERROR", "Failed to process verified reward.");
  }

  const payload = data as {
    xpAwarded?: number;
    duplicatePrevented?: boolean;
    totalXp?: number;
    level?: number;
    awardedBadgeIds?: string[];
  } | null;

  return {
    xpAwarded: payload?.xpAwarded ?? 0,
    duplicatePrevented: Boolean(payload?.duplicatePrevented),
    totalXp: payload?.totalXp ?? 0,
    level: payload?.level ?? 1,
    awardedBadgeIds: payload?.awardedBadgeIds ?? [],
  };
}

export async function upsertGamificationLimitsRow(params: {
  limits: GamificationLimits;
  updatedBy: string;
}): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("gamification_settings").upsert({
    id: 1,
    max_quest_xp: params.limits.maxQuestXp,
    max_mini_game_xp: params.limits.maxMiniGameXp,
    max_assessment_xp: params.limits.maxAssessmentXp,
    max_milestone_xp: params.limits.maxMilestoneXp,
    updated_by: params.updatedBy,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to update gamification reward limits."
    );
  }
}

export async function upsertLevelThresholdRow(
  threshold: LevelThresholdRecord
): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("gamification_level_thresholds")
    .upsert({
      level: threshold.level,
      title: threshold.title,
      min_xp: threshold.minXp,
    });

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to save level threshold.");
  }
}

export async function upsertConfigurableBadgeRow(params: {
  id?: string;
  code: string;
  name: string;
  description: string;
  triggerType: BadgeTriggerType;
  triggerThreshold: number;
  isActive: boolean;
}): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const row = {
    code: params.code,
    name: params.name,
    description: params.description,
    xp_threshold:
      params.triggerType === "xp_threshold" ? params.triggerThreshold : 0,
    trigger_type: params.triggerType,
    trigger_threshold: params.triggerThreshold,
    is_active: params.isActive,
  };

  const { error } = params.id
    ? await supabase.from("badges").update(row).eq("id", params.id)
    : await supabase.from("badges").upsert(row, { onConflict: "code" });

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to save achievement badge.");
  }
}
