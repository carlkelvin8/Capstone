import { AppError } from "@/shared/errors/app-error";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import type { AssessmentType, MiniGameType } from "@/shared/supabase/types";
import type { CmsFilterInput, ContentStatus } from "./schemas";

export interface LearningModuleRecord {
  id: string;
  title: string;
  summary: string;
  subject_id: string;
  grade_level_id: string;
  game_map_id: string | null;
  author_id: string;
  objectives: string[];
  status: ContentStatus;
  is_published: boolean;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface LessonCmsRecord {
  id: string;
  module_id: string;
  title: string;
  instructions: string | null;
  body_markdown: string;
  order_index: number;
  estimated_minutes: number;
  image_url: string | null;
  resource_urls: string[];
  status: ContentStatus;
  author_id: string | null;
  version: number;
  created_at: string;
}

export interface QuestCmsRecord {
  id: string;
  title: string;
  description: string;
  learning_module_id: string | null;
  game_map_id: string | null;
  created_by: string;
  npc_identifier?: string;
  npc_name?: string;
  npc_dialogue: string | null;
  npc_completion_dialogue?: string | null;
  instructions: string | null;
  learning_objectives?: string[];
  prerequisite_quest_id: string | null;
  required_lesson_ids: string[];
  mini_game_id: string | null;
  assessment_id: string | null;
  badge_id?: string | null;
  xp_reward: number;
  status: ContentStatus;
  version: number;
  created_at: string;
}

export interface MiniGameCmsRecord {
  id: string;
  title: string;
  game_type: MiniGameType;
  lesson_id: string | null;
  instructions: string | null;
  passing_score?: number;
  xp_reward?: number;
  config_json: {
    items?: Array<{ prompt: string; answer: string }>;
    pairs?: Array<{
      id: string;
      leftLabel: string;
      leftImageUrl?: string;
      rightLabel: string;
      feedback?: string;
    }>;
    mode?: "sequence" | "category";
    questions?: Array<{
      id: string;
      prompt: string;
      options: string[];
      correctIndex: number;
      feedback?: string;
    }>;
  };
  created_by: string;
  status: ContentStatus;
  version: number;
  created_at: string;
}

export interface AssessmentQuestionRecord {
  id: string;
  assessment_id: string;
  prompt: string;
  question_type?: "multiple_choice" | "true_false";
  options_json: string[];
  correct_option_index: number;
  points: number;
  order_index: number;
  explanation: string | null;
}

export interface SanitizedStudentQuestion {
  id: string;
  prompt: string;
  question_type?: "multiple_choice" | "true_false";
  choices: string[];
  points: number;
  order_index: number;
}

export interface AssessmentCmsRecord {
  id: string;
  title: string;
  assessment_type: AssessmentType;
  passing_score: number;
  max_attempts: number;
  xp_reward?: number;
  show_explanations?: boolean;
  boss_character_id?: string | null;
  boss_name?: string;
  boss_max_hp?: number;
  student_max_hp?: number;
  instructions: string | null;
  created_by: string;
  status: ContentStatus;
  version: number;
  created_at: string;
  questions?: AssessmentQuestionRecord[];
}

export async function listLearningModulesByAuthor(
  authorId: string | null,
  filters: CmsFilterInput = { q: "", status: "all" }
): Promise<LearningModuleRecord[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("learning_modules")
    .select(
      "id, title, summary, subject_id, grade_level_id, game_map_id, author_id, objectives, status, is_published, version, created_at, updated_at"
    )
    .order("created_at", { ascending: false });

  if (authorId) query = query.eq("author_id", authorId);

  if (filters.q) {
    query = query.ilike("title", `%${filters.q.replace(/[%_]/g, "\\$&")}%`);
  }
  if (filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  const { data, error } = await query;
  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load learning units.");
  }
  return (data ?? []) as LearningModuleRecord[];
}

export async function fetchLearningUnitById(
  id: string
): Promise<LearningModuleRecord | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("learning_modules")
    .select(
      "id, title, summary, subject_id, grade_level_id, game_map_id, author_id, objectives, status, is_published, version, created_at, updated_at"
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load learning unit.");
  }
  return data as LearningModuleRecord | null;
}

export async function listLessonsByAuthor(
  authorId: string | null,
  filters: CmsFilterInput = { q: "", status: "all" }
): Promise<LessonCmsRecord[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("lessons")
    .select(
      "id, module_id, title, instructions, body_markdown, order_index, estimated_minutes, image_url, resource_urls, status, author_id, version, created_at"
    )
    .order("order_index", { ascending: true });

  if (authorId) query = query.eq("author_id", authorId);

  if (filters.q) {
    query = query.ilike("title", `%${filters.q.replace(/[%_]/g, "\\$&")}%`);
  }
  if (filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  const { data, error } = await query;
  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load lessons.");
  }
  return (data ?? []) as LessonCmsRecord[];
}

export async function fetchLessonById(
  id: string
): Promise<LessonCmsRecord | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("lessons")
    .select(
      "id, module_id, title, instructions, body_markdown, order_index, estimated_minutes, image_url, resource_urls, status, author_id, version, created_at"
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load lesson.");
  }
  return data as LessonCmsRecord | null;
}

export async function listQuestsCmsByAuthor(
  authorId: string,
  filters: CmsFilterInput = { q: "", status: "all" }
): Promise<QuestCmsRecord[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("quests")
    .select(
      "id, title, description, learning_module_id, game_map_id, created_by, npc_identifier, npc_name, npc_dialogue, npc_completion_dialogue, instructions, learning_objectives, prerequisite_quest_id, required_lesson_ids, mini_game_id, assessment_id, badge_id, xp_reward, status, version, created_at"
    )
    .eq("created_by", authorId)
    .order("created_at", { ascending: false });

  if (filters.q) {
    query = query.ilike("title", `%${filters.q.replace(/[%_]/g, "\\$&")}%`);
  }
  if (filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  const { data, error } = await query;
  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load quests.");
  }
  return (data ?? []) as QuestCmsRecord[];
}

export async function fetchQuestCmsById(
  id: string
): Promise<QuestCmsRecord | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("quests")
    .select(
      "id, title, description, learning_module_id, game_map_id, created_by, npc_identifier, npc_name, npc_dialogue, npc_completion_dialogue, instructions, learning_objectives, prerequisite_quest_id, required_lesson_ids, mini_game_id, assessment_id, badge_id, xp_reward, status, version, created_at"
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load quest.");
  }
  return data as QuestCmsRecord | null;
}

export async function listMiniGamesCmsByAuthor(
  authorId: string,
  filters: CmsFilterInput = { q: "", status: "all" }
): Promise<MiniGameCmsRecord[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("mini_games")
    .select(
      "id, title, game_type, lesson_id, instructions, config_json, created_by, status, version, created_at"
    )
    .eq("created_by", authorId)
    .order("created_at", { ascending: false });

  if (filters.q) {
    query = query.ilike("title", `%${filters.q.replace(/[%_]/g, "\\$&")}%`);
  }
  if (filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  const { data, error } = await query;
  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load mini-games.");
  }
  return (data ?? []) as MiniGameCmsRecord[];
}

export async function fetchMiniGameCmsById(
  id: string
): Promise<MiniGameCmsRecord | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("mini_games")
    .select(
      "id, title, game_type, lesson_id, instructions, passing_score, xp_reward, config_json, created_by, status, version, created_at"
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load mini-game.");
  }
  return data as MiniGameCmsRecord | null;
}

export async function listAssessmentsCmsByAuthor(
  authorId: string,
  filters: CmsFilterInput = { q: "", status: "all" }
): Promise<AssessmentCmsRecord[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("assessments")
    .select(
      "id, title, assessment_type, passing_score, max_attempts, instructions, created_by, status, version, created_at"
    )
    .eq("created_by", authorId)
    .order("created_at", { ascending: false });

  if (filters.q) {
    query = query.ilike("title", `%${filters.q.replace(/[%_]/g, "\\$&")}%`);
  }
  if (filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  const { data, error } = await query;
  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load assessments.");
  }
  return (data ?? []) as AssessmentCmsRecord[];
}

export async function fetchAssessmentCmsById(
  id: string
): Promise<AssessmentCmsRecord | null> {
  const supabase = await createSupabaseServerClient();
  const [assRes, qRes] = await Promise.all([
    supabase
      .from("assessments")
      .select(
        "id, title, assessment_type, passing_score, max_attempts, xp_reward, show_explanations, boss_character_id, boss_name, boss_max_hp, student_max_hp, instructions, created_by, status, version, created_at"
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("assessment_questions")
      .select(
        "id, assessment_id, prompt, question_type, options_json, correct_option_index, points, order_index, explanation"
      )
      .eq("assessment_id", id)
      .order("order_index", { ascending: true }),
  ]);

  if (assRes.error || qRes.error) {
    throw new AppError("DATABASE_ERROR", "Failed to load assessment.");
  }
  if (!assRes.data) return null;

  return {
    ...(assRes.data as AssessmentCmsRecord),
    questions: (qRes.data ?? []) as AssessmentQuestionRecord[],
  };
}

export function sanitizeQuestionsForStudent(
  questions: AssessmentQuestionRecord[]
): SanitizedStudentQuestion[] {
  return questions.map((q) => ({
    id: q.id,
    prompt: q.prompt,
    question_type: q.question_type,
    choices: q.options_json,
    points: q.points,
    order_index: q.order_index,
  }));
}

export async function recordContentVersionSnapshot(
  entityType: "unit" | "lesson" | "quest" | "mini_game" | "assessment",
  entityId: string,
  versionNumber: number,
  snapshotJson: Record<string, unknown>,
  createdBy: string
): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("content_versions").insert({
    entity_type: entityType,
    entity_id: entityId,
    version_number: versionNumber,
    snapshot_json: snapshotJson,
    created_by: createdBy,
  });

  if (error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to record content version snapshot."
    );
  }
}

export async function fetchCmsHubCounts(authorId: string) {
  const supabase = await createSupabaseServerClient();
  const [unitsRes, lessonsRes, questsRes, gamesRes, assessRes] =
    await Promise.all([
      supabase
        .from("learning_modules")
        .select("id", { count: "exact", head: true })
        .eq("author_id", authorId),
      supabase
        .from("lessons")
        .select("id", { count: "exact", head: true })
        .eq("author_id", authorId),
      supabase
        .from("quests")
        .select("id", { count: "exact", head: true })
        .eq("created_by", authorId),
      supabase
        .from("mini_games")
        .select("id", { count: "exact", head: true })
        .eq("created_by", authorId),
      supabase
        .from("assessments")
        .select("id", { count: "exact", head: true })
        .eq("created_by", authorId),
    ]);

  return {
    unitsCount: unitsRes.count ?? 0,
    lessonsCount: lessonsRes.count ?? 0,
    questsCount: questsRes.count ?? 0,
    miniGamesCount: gamesRes.count ?? 0,
    assessmentsCount: assessRes.count ?? 0,
  };
}
