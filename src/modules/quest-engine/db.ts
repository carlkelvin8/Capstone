import { AppError } from "@/shared/errors/app-error";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import type { QuestRow } from "@/shared/supabase/types";
import { fetchStudentEnrollmentContext } from "@/modules/student/db";

export interface RawQuestEngineRecord {
  id: string;
  title: string;
  description: string;
  game_map_id: string | null;
  learning_module_id: string | null;
  npc_identifier: string;
  npc_name: string;
  npc_dialogue: string | null;
  npc_completion_dialogue: string | null;
  instructions: string | null;
  learning_objectives: string[];
  prerequisite_quest_id: string | null;
  required_lesson_ids: string[];
  mini_game_id: string | null;
  assessment_id: string | null;
  badge_id: string | null;
  xp_reward: number;
  status: string;
  version: number;
  created_at: string;
}

export async function listQuestsForAuthor(authorId: string): Promise<QuestRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("quests")
    .select(
      "id, title, description, classroom_id, learning_module_id, game_map_id, created_by, xp_reward, status, created_at, updated_at"
    )
    .eq("created_by", authorId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load authored quests.");
  }

  return (data ?? []) as QuestRow[];
}

export async function listPublishedQuests(): Promise<QuestRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("quests")
    .select(
      "id, title, description, classroom_id, learning_module_id, game_map_id, created_by, xp_reward, status, created_at, updated_at"
    )
    .eq("status", "published")
    .order("created_at", { ascending: false });

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load published quests.");
  }

  return (data ?? []) as QuestRow[];
}

export async function fetchQuestEligibilityBundle(
  studentId: string,
  questId: string
) {
  const supabase = await createSupabaseServerClient();
  const [questRes, progressRes, enrollCtx] = await Promise.all([
    supabase
      .from("quests")
      .select(
        "id, title, description, game_map_id, learning_module_id, npc_identifier, npc_name, npc_dialogue, npc_completion_dialogue, instructions, learning_objectives, prerequisite_quest_id, required_lesson_ids, mini_game_id, assessment_id, badge_id, xp_reward, status, version, created_at"
      )
      .eq("id", questId)
      .maybeSingle(),
    supabase
      .from("student_quest_progress")
      .select("quest_id, status, mentor_interacted_at, xp_earned")
      .eq("student_id", studentId),
    fetchStudentEnrollmentContext(studentId),
  ]);

  if (questRes.error || progressRes.error) {
    throw new AppError("DATABASE_ERROR", "Failed to load quest eligibility.");
  }

  const quest = questRes.data as RawQuestEngineRecord | null;
  if (!quest) {
    return null;
  }

  let worldIsActive = true;
  let worldSubjectId: string | null = null;
  if (quest.game_map_id) {
    const { data: worldRow } = await supabase
      .from("game_maps")
      .select("is_active, subject_id")
      .eq("id", quest.game_map_id)
      .maybeSingle();
    worldIsActive = Boolean(worldRow?.is_active);
    worldSubjectId = worldRow?.subject_id ?? null;
  }

  const completedQuestIds = new Set<string>(
    (progressRes.data ?? [])
      .filter((p) => p.status === "completed")
      .map((p) => p.quest_id)
  );

  const currentProgress =
    (progressRes.data ?? []).find((p) => p.quest_id === questId) ?? null;

  return {
    quest,
    worldIsActive,
    worldSubjectId,
    enrolledSubjectIds: enrollCtx.enrolledSubjectIds,
    completedQuestIds,
    currentProgress,
  };
}

export async function fetchWorldQuestsGraphData(
  studentId: string,
  worldId: string
) {
  const supabase = await createSupabaseServerClient();

  const [
    questsRes,
    progressRes,
    lessonDoneRes,
    miniGameDoneRes,
    submissionsRes,
  ] = await Promise.all([
    supabase
      .from("quests")
      .select(
        "id, title, description, game_map_id, learning_module_id, npc_identifier, npc_name, npc_dialogue, npc_completion_dialogue, instructions, learning_objectives, prerequisite_quest_id, required_lesson_ids, mini_game_id, assessment_id, badge_id, xp_reward, status, version, created_at"
      )
      .eq("game_map_id", worldId)
      .eq("status", "published")
      .order("created_at", { ascending: true }),
    supabase
      .from("student_quest_progress")
      .select("quest_id, status, mentor_interacted_at, xp_earned")
      .eq("student_id", studentId),
    supabase
      .from("student_lesson_completions")
      .select("quest_id, lesson_id")
      .eq("student_id", studentId),
    supabase
      .from("student_minigame_attempts")
      .select("mini_game_id, completed")
      .eq("student_id", studentId)
      .eq("completed", true),
    supabase
      .from("assessment_submissions")
      .select("assessment_id, score_percent, passed, submitted_at")
      .eq("student_id", studentId)
      .order("submitted_at", { ascending: false }),
  ]);

  if (
    questsRes.error ||
    progressRes.error ||
    lessonDoneRes.error ||
    miniGameDoneRes.error ||
    submissionsRes.error
  ) {
    throw new AppError("DATABASE_ERROR", "Failed to load world quest graph.");
  }

  const quests = (questsRes.data ?? []) as RawQuestEngineRecord[];

  const allLessonIds = Array.from(
    new Set(quests.flatMap((q) => q.required_lesson_ids ?? []))
  );
  const allMiniGameIds = Array.from(
    new Set(quests.map((q) => q.mini_game_id).filter((id): id is string => Boolean(id)))
  );
  const allAssessmentIds = Array.from(
    new Set(
      quests.map((q) => q.assessment_id).filter((id): id is string => Boolean(id))
    )
  );

  const miniGameReader =
    allMiniGameIds.length > 0 && process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createSupabaseAdminClient()
      : supabase;

  const [lessonsRes, miniGamesRes, assessmentsRes] = await Promise.all([
    allLessonIds.length > 0
      ? supabase
          .from("lessons")
          .select("id, title, instructions, body_markdown, estimated_minutes")
          .in("id", allLessonIds)
          .eq("status", "published")
          .order("order_index", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    allMiniGameIds.length > 0
      ? miniGameReader
          .from("mini_games")
          .select("id, title, game_type, instructions, passing_score, config_json")
          .in("id", allMiniGameIds)
          .eq("status", "published")
      : Promise.resolve({ data: [], error: null }),
    allAssessmentIds.length > 0
      ? supabase
          .from("assessments")
          .select("id, title, instructions, passing_score, max_attempts")
          .in("id", allAssessmentIds)
          .eq("status", "published")
      : Promise.resolve({ data: [], error: null }),
  ]);

  // Fetch sanitized questions via admin client (since RLS blocks direct student read of assessment_questions to protect correct_option_index)
  let sanitizedQuestionsByAssessment = new Map<
    string,
    Array<{ id: string; prompt: string; choices: string[]; points: number }>
  >();

  if (allAssessmentIds.length > 0 && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = createSupabaseAdminClient();
    const { data: qRows } = await admin
      .from("assessment_questions")
      .select("id, assessment_id, prompt, options_json, points, order_index")
      .in("assessment_id", allAssessmentIds)
      .order("order_index", { ascending: true });

    sanitizedQuestionsByAssessment = new Map();
    for (const row of qRows ?? []) {
      const list = sanitizedQuestionsByAssessment.get(row.assessment_id) ?? [];
      list.push({
        id: row.id,
        prompt: row.prompt,
        choices: row.options_json as string[],
        points: row.points,
      });
      sanitizedQuestionsByAssessment.set(row.assessment_id, list);
    }
  }

  return {
    quests,
    progressRows: progressRes.data ?? [],
    lessonCompletions: lessonDoneRes.data ?? [],
    completedMiniGameIds: new Set(
      (miniGameDoneRes.data ?? []).map((m) => m.mini_game_id)
    ),
    submissions: submissionsRes.data ?? [],
    lessons: lessonsRes.data ?? [],
    miniGames: miniGamesRes.data ?? [],
    assessments: assessmentsRes.data ?? [],
    sanitizedQuestionsByAssessment,
  };
}

export async function upsertQuestMentorInteraction(
  studentId: string,
  questId: string
): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("student_quest_progress")
    .select("id, status, mentor_interacted_at")
    .eq("student_id", studentId)
    .eq("quest_id", questId)
    .maybeSingle();

  const nowIso = new Date().toISOString();

  if (existing) {
    if (existing.status === "completed") return;
    const { error } = await supabase
      .from("student_quest_progress")
      .update({
        status: "in_progress",
        started_at: existing.mentor_interacted_at ?? nowIso,
        mentor_interacted_at: existing.mentor_interacted_at ?? nowIso,
        updated_at: nowIso,
      })
      .eq("id", existing.id);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to update quest progress.");
    }
    return;
  }

  const { error } = await supabase.from("student_quest_progress").insert({
    student_id: studentId,
    quest_id: questId,
    status: "in_progress",
    started_at: nowIso,
    mentor_interacted_at: nowIso,
    updated_at: nowIso,
  });

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to start quest.");
  }
}

export async function insertStudentLessonCompletion(
  studentId: string,
  questId: string,
  lessonId: string
): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("student_lesson_completions").upsert(
    {
      student_id: studentId,
      quest_id: questId,
      lesson_id: lessonId,
    },
    { onConflict: "student_id,quest_id,lesson_id" }
  );

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to record lesson completion.");
  }
}

export async function insertStudentMiniGameAttempt(
  studentId: string,
  questId: string,
  miniGameId: string,
  scorePercent: number,
  completed: boolean,
  answersJson: Record<string, unknown> = {},
  version = 1
): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("student_minigame_attempts").insert({
    student_id: studentId,
    quest_id: questId,
    mini_game_id: miniGameId,
    score_percent: scorePercent,
    completed,
    answers_json: answersJson,
    mini_game_version: version,
  });

  if (error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to record mini-game challenge attempt."
    );
  }
}

export async function fetchPublishedMiniGameForQuest(miniGameId: string): Promise<{
  id: string;
  game_type: string;
  passing_score: number;
  version: number;
  status: string;
  config_json: Record<string, unknown>;
} | null> {
  const client = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createSupabaseAdminClient()
    : await createSupabaseServerClient();
  const { data, error } = await client
    .from("mini_games")
    .select("id, game_type, passing_score, version, status, config_json")
    .eq("id", miniGameId)
    .maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load mini-game configuration.");
  }

  return data as {
    id: string;
    game_type: string;
    passing_score: number;
    version: number;
    status: string;
    config_json: Record<string, unknown>;
  } | null;
}

export async function fetchQuestCompletionCheckData(
  studentId: string,
  questId: string,
  miniGameId: string | null,
  assessmentId: string | null
) {
  const supabase = await createSupabaseServerClient();
  const [progressRes, lessonsRes, mgRes, subRes] = await Promise.all([
    supabase
      .from("student_quest_progress")
      .select("status, mentor_interacted_at")
      .eq("student_id", studentId)
      .eq("quest_id", questId)
      .maybeSingle(),
    supabase
      .from("student_lesson_completions")
      .select("lesson_id")
      .eq("student_id", studentId)
      .eq("quest_id", questId),
    miniGameId
      ? supabase
          .from("student_minigame_attempts")
          .select("id")
          .eq("student_id", studentId)
          .eq("mini_game_id", miniGameId)
          .eq("completed", true)
          .limit(1)
      : Promise.resolve({ data: [], error: null }),
    assessmentId
      ? supabase
          .from("assessment_submissions")
          .select("id")
          .eq("student_id", studentId)
          .eq("assessment_id", assessmentId)
          .eq("passed", true)
          .limit(1)
      : Promise.resolve({ data: [], error: null }),
  ]);

  return {
    alreadyCompleted: progressRes.data?.status === "completed",
    mentorInteracted: Boolean(progressRes.data?.mentor_interacted_at),
    completedLessonIds: new Set(
      (lessonsRes.data ?? []).map((r) => r.lesson_id)
    ),
    miniGameCompleted: Boolean(mgRes.data && mgRes.data.length > 0),
    assessmentPassed: Boolean(subRes.data && subRes.data.length > 0),
  };
}

export async function fetchAssessmentForServerGrading(
  studentId: string,
  assessmentId: string
) {
  const admin = createSupabaseAdminClient();
  const [assRes, qRes, subsRes] = await Promise.all([
    admin
      .from("assessments")
      .select("id, passing_score, max_attempts, status, version")
      .eq("id", assessmentId)
      .maybeSingle(),
    admin
      .from("assessment_questions")
      .select(
        "id, correct_option_index, points, explanation, order_index"
      )
      .eq("assessment_id", assessmentId)
      .order("order_index", { ascending: true }),
    admin
      .from("assessment_submissions")
      .select("id, passed")
      .eq("student_id", studentId)
      .eq("assessment_id", assessmentId),
  ]);

  if (assRes.error || qRes.error || subsRes.error || !assRes.data) {
    throw new AppError("NOT_FOUND", "Assessment not found.");
  }

  return {
    assessment: assRes.data,
    questions: qRes.data ?? [],
    previousSubmissions: subsRes.data ?? [],
  };
}

export async function insertGradedAssessmentSubmission(params: {
  studentId: string;
  assessmentId: string;
  assessmentVersion: number;
  answers: number[];
  scorePercent: number;
  passed: boolean;
}): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("assessment_submissions").insert({
    student_id: params.studentId,
    assessment_id: params.assessmentId,
    assessment_version: params.assessmentVersion,
    answers_json: params.answers,
    score_percent: params.scorePercent,
    passed: params.passed,
  });

  if (error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to record assessment submission."
    );
  }
}

export async function executeCompleteQuestRpc(
  studentId: string,
  questId: string
): Promise<{
  completed: boolean;
  alreadyCompleted: boolean;
  xpAwarded: number;
  totalXp: number;
  awardedBadgeIds: string[];
  unlockedQuestIds: string[];
}> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("complete_quest_transaction", {
    p_student_id: studentId,
    p_quest_id: questId,
  });

  if (error) {
    const msg = error.message ?? "Quest completion failed.";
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
    throw new AppError("DATABASE_ERROR", "Unable to complete quest.");
  }

  const { data: dependentQuests } = await supabase
    .from("quests")
    .select("id")
    .eq("prerequisite_quest_id", questId)
    .eq("status", "published");

  const rpcPayload = data as {
    completed: boolean;
    alreadyCompleted: boolean;
    xpAwarded: number;
    totalXp: number;
    awardedBadgeIds: string[];
  };

  return {
    completed: Boolean(rpcPayload?.completed),
    alreadyCompleted: Boolean(rpcPayload?.alreadyCompleted),
    xpAwarded: rpcPayload?.xpAwarded ?? 0,
    totalXp: rpcPayload?.totalXp ?? 0,
    awardedBadgeIds: rpcPayload?.awardedBadgeIds ?? [],
    unlockedQuestIds: (dependentQuests ?? []).map((q) => q.id),
  };
}
