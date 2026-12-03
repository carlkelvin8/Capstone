import { AppError } from "@/shared/errors/app-error";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import { fetchStudentEnrollmentContext } from "@/modules/student/db";
import { fetchLearningUnitById, type LearningModuleRecord, type LessonCmsRecord } from "./db";

export function canReadModule(module: Pick<LearningModuleRecord, "id" | "status" | "subject_id" | "grade_level_id">, context: {enrolledSubjectGrades: Set<string>; assignedModuleIds: Set<string>}) {
  return module.status === "published" && (context.enrolledSubjectGrades.has(`${module.subject_id}:${module.grade_level_id}`) || context.assignedModuleIds.has(module.id));
}

export async function getStudentModuleCatalog(studentId: string) {
  const db = await createSupabaseServerClient();
  const [context, modules, subjects] = await Promise.all([
    fetchStudentEnrollmentContext(studentId),
    db.from("learning_modules").select("*").eq("status", "published").order("title"),
    db.from("subjects").select("id, name").order("name"),
  ]);
  if (modules.error || subjects.error) throw new AppError("DATABASE_ERROR", "Unable to load subject modules.");
  const visible = ((modules.data ?? []) as LearningModuleRecord[]).filter(m => canReadModule(m, context));
  return { modules: visible, subjects: ((subjects.data ?? []) as Array<{id: string; name: string}>).filter(subject => context.enrolledSubjectIds.has(subject.id) || visible.some(module => module.subject_id === subject.id)) };
}

export async function getStudentModuleDetail(studentId: string, moduleId: string) {
  const [module, context] = await Promise.all([fetchLearningUnitById(moduleId), fetchStudentEnrollmentContext(studentId)]);
  if (!module || !canReadModule(module, context)) throw new AppError("NOT_FOUND", "This module is unavailable for your subjects.");
  const db = await createSupabaseServerClient();
  const lessons = await db.from("lessons").select("*").eq("module_id", moduleId).eq("status", "published").order("order_index");
  if (lessons.error) throw new AppError("DATABASE_ERROR", "Unable to load module lessons.");
  return { module, lessons: (lessons.data ?? []) as LessonCmsRecord[] };
}

export async function getStudentLessonDetail(studentId: string, lessonId: string) {
  const db = await createSupabaseServerClient();
  const result = await db.from("lessons").select("*").eq("id", lessonId).eq("status", "published").maybeSingle();
  if (result.error) throw new AppError("DATABASE_ERROR", "Unable to load lesson.");
  if (!result.data) throw new AppError("NOT_FOUND", "Lesson unavailable.");
  const lesson = result.data as LessonCmsRecord;
  const detail = await getStudentModuleDetail(studentId, lesson.module_id);
  const activities = await db.from("mini_games").select("id, title, instructions").eq("lesson_id", lessonId).eq("status", "published");
  if (activities.error) throw new AppError("DATABASE_ERROR", "Unable to load learning activities.");
  return { ...detail, lesson, activities: (activities.data ?? []) as Array<{id: string; title: string; instructions: string | null}> };
}
