import { isSupabaseConfigured } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";
import {
  assertContentAuthorAccess,
  assertContentOwnership,
  assertPublishedForStudent,
} from "./auth";
import {
  fetchAssessmentCmsById,
  fetchCmsHubCounts,
  fetchLearningUnitById,
  fetchLessonById,
  fetchMiniGameCmsById,
  fetchQuestCmsById,
  listAssessmentsCmsByAuthor,
  listLearningModulesByAuthor,
  listLessonsByAuthor,
  listMiniGamesCmsByAuthor,
  listQuestsCmsByAuthor,
  sanitizeQuestionsForStudent,
  type AssessmentCmsRecord,
  type LearningModuleRecord,
  type LessonCmsRecord,
  type MiniGameCmsRecord,
  type QuestCmsRecord,
  type SanitizedStudentQuestion,
} from "./db";
import { cmsFilterSchema, type CmsFilterInput } from "./schemas";

export async function getCmsHubSummary(
  authorId: string,
  role: UserRole | null
) {
  assertContentAuthorAccess(role);
  if (!isSupabaseConfigured()) {
    return {
      unitsCount: 0,
      lessonsCount: 0,
      questsCount: 0,
      miniGamesCount: 0,
      assessmentsCount: 0,
    };
  }
  return fetchCmsHubCounts(authorId);
}

export async function getTeacherLearningModules(
  authorId: string,
  role: UserRole | null,
  rawFilters: Partial<CmsFilterInput> = {}
): Promise<LearningModuleRecord[]> {
  assertContentAuthorAccess(role);
  const filters = cmsFilterSchema.parse(rawFilters);
  if (!isSupabaseConfigured()) return [];
  return listLearningModulesByAuthor(role === "admin" ? null : authorId, filters);
}

export async function getAuthorizedUnitDetail(
  actorId: string,
  role: UserRole | null,
  id: string
): Promise<LearningModuleRecord> {
  assertContentAuthorAccess(role);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }
  const unit = await fetchLearningUnitById(id);
  if (!unit) throw new AppError("NOT_FOUND", "Learning unit not found.");
  assertContentOwnership(actorId, unit.author_id, role);
  return unit;
}

export async function getTeacherLessons(
  authorId: string,
  role: UserRole | null,
  rawFilters: Partial<CmsFilterInput> = {}
): Promise<LessonCmsRecord[]> {
  assertContentAuthorAccess(role);
  const filters = cmsFilterSchema.parse(rawFilters);
  if (!isSupabaseConfigured()) return [];
  return listLessonsByAuthor(role === "admin" ? null : authorId, filters);
}

export async function getAuthorizedLessonDetail(
  actorId: string,
  role: UserRole | null,
  id: string
): Promise<LessonCmsRecord> {
  assertContentAuthorAccess(role);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }
  const lesson = await fetchLessonById(id);
  if (!lesson) throw new AppError("NOT_FOUND", "Lesson not found.");
  assertContentOwnership(actorId, lesson.author_id, role);
  return lesson;
}

export async function getTeacherQuestsCms(
  authorId: string,
  role: UserRole | null,
  rawFilters: Partial<CmsFilterInput> = {}
): Promise<QuestCmsRecord[]> {
  assertContentAuthorAccess(role);
  const filters = cmsFilterSchema.parse(rawFilters);
  if (!isSupabaseConfigured()) return [];
  return listQuestsCmsByAuthor(authorId, filters);
}

export async function getAuthorizedQuestDetail(
  actorId: string,
  role: UserRole | null,
  id: string
): Promise<QuestCmsRecord> {
  assertContentAuthorAccess(role);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }
  const quest = await fetchQuestCmsById(id);
  if (!quest) throw new AppError("NOT_FOUND", "Quest not found.");
  assertContentOwnership(actorId, quest.created_by, role);
  return quest;
}

export async function getTeacherMiniGamesCms(
  authorId: string,
  role: UserRole | null,
  rawFilters: Partial<CmsFilterInput> = {}
): Promise<MiniGameCmsRecord[]> {
  assertContentAuthorAccess(role);
  const filters = cmsFilterSchema.parse(rawFilters);
  if (!isSupabaseConfigured()) return [];
  return listMiniGamesCmsByAuthor(authorId, filters);
}

export async function getAuthorizedMiniGameDetail(
  actorId: string,
  role: UserRole | null,
  id: string
): Promise<MiniGameCmsRecord> {
  assertContentAuthorAccess(role);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }
  const miniGame = await fetchMiniGameCmsById(id);
  if (!miniGame) throw new AppError("NOT_FOUND", "Mini-game not found.");
  assertContentOwnership(actorId, miniGame.created_by, role);
  return miniGame;
}

export async function getTeacherAssessmentsCms(
  authorId: string,
  role: UserRole | null,
  rawFilters: Partial<CmsFilterInput> = {}
): Promise<AssessmentCmsRecord[]> {
  assertContentAuthorAccess(role);
  const filters = cmsFilterSchema.parse(rawFilters);
  if (!isSupabaseConfigured()) return [];
  return listAssessmentsCmsByAuthor(authorId, filters);
}

export async function getAuthorizedAssessmentDetail(
  actorId: string,
  role: UserRole | null,
  id: string
): Promise<AssessmentCmsRecord> {
  assertContentAuthorAccess(role);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }
  const assessment = await fetchAssessmentCmsById(id);
  if (!assessment) throw new AppError("NOT_FOUND", "Assessment not found.");
  assertContentOwnership(actorId, assessment.created_by, role);
  return assessment;
}

// Student-safe assessment reader: blocks unpublished assessments and strips correct_option_index
export async function getStudentAssessmentForAttempt(
  role: UserRole | null,
  assessmentId: string
): Promise<{
  id: string;
  title: string;
  instructions: string | null;
  passing_score: number;
  version: number;
  questions: SanitizedStudentQuestion[];
}> {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  const assessment = await fetchAssessmentCmsById(assessmentId);
  if (!assessment) {
    throw new AppError("NOT_FOUND", "Assessment not found.");
  }
  assertPublishedForStudent(assessment.status, role);

  return {
    id: assessment.id,
    title: assessment.title,
    instructions: assessment.instructions,
    passing_score: assessment.passing_score,
    version: assessment.version,
    questions: sanitizeQuestionsForStudent(assessment.questions ?? []),
  };
}
