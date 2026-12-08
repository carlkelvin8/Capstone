import { AppError } from "@/shared/errors/app-error";
import { isSqliteMode } from "@/shared/config/env";
import { getSqliteDb } from "@/shared/sqlite/schema-and-seed";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import type { TeacherProgressFilterInput } from "./schemas";
import type {
  TeacherAssessmentAnalyticsData,
  TeacherClassroomAnalyticsData,
  TeacherProgressOverviewData,
  TeacherStudentAnalyticsDetail,
  TeacherStudentProgressSummaryRow,
} from "./types";

type WithoutStudentLevels<T> = Omit<T, "studentRows"> & {
  studentRows: Omit<TeacherStudentProgressSummaryRow, "level">[];
};

async function analyticsRpc<T>(name: string, args: Record<string, unknown>): Promise<T | null> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc(name, args);
  if (error) throw new AppError("DATABASE_ERROR", "Failed to load teacher progress analytics.");
  return data as T | null;
}

function filterArgs(filters: TeacherProgressFilterInput) {
  return {
    p_classroom_id: filters.classroomId ?? null,
    p_grade_id: filters.gradeLevelId ?? null,
    p_subject_id: filters.subjectId ?? null,
    p_search: filters.q,
    p_page: filters.page,
    p_size: filters.pageSize,
  };
}

export async function fetchTeacherProgressOverview(filters: TeacherProgressFilterInput) {
  const result = await analyticsRpc<WithoutStudentLevels<TeacherProgressOverviewData>>("get_teacher_progress_summary", {
    ...filterArgs(filters),
    p_class_detail: false,
    p_activity_page: 1,
  });
  if (!result) throw new AppError("DATABASE_ERROR", "Failed to load teacher progress overview.");
  return result;
}

export function fetchTeacherClassProgress(classroomId: string, filters: TeacherProgressFilterInput) {
  return analyticsRpc<WithoutStudentLevels<TeacherClassroomAnalyticsData>>("get_teacher_progress_summary", {
    ...filterArgs(filters),
    p_classroom_id: classroomId,
    p_grade_id: null,
    p_subject_id: null,
    p_class_detail: true,
    p_activity_page: filters.activityPage,
  });
}

export async function fetchTeacherAssessmentAnalysis(filters: TeacherProgressFilterInput) {
  const result = await analyticsRpc<TeacherAssessmentAnalyticsData>("get_teacher_assessment_analysis", {
    ...filterArgs(filters),
    p_assessment_id: filters.assessmentId ?? null,
  });
  if (!result) throw new AppError("DATABASE_ERROR", "Failed to load assessment analytics.");
  return result;
}

export function fetchTeacherStudentProgress(studentId: string, questPage: number, attemptPage: number) {
  return analyticsRpc<Omit<TeacherStudentAnalyticsDetail, "level" | "levelTitle">>("get_teacher_student_progress", {
    p_student_id: studentId,
    p_quest_page: questPage,
    p_attempt_page: attemptPage,
  });
}

export async function canInspectTeacherProgressSubmission(actorId: string, submissionId: string) {
  if (isSqliteMode()) {
    return Boolean(getSqliteDb().prepare(`
      select 1 from profiles actor
      join classrooms c on (c.teacher_id = actor.id or actor.role = 'admin') and not c.is_archived
      join classroom_enrollments e on e.classroom_id = c.id
      join assessment_submissions s on s.student_id = e.student_id
      where actor.id = ? and actor.is_active and actor.role in ('teacher', 'admin') and s.id = ?
      limit 1
    `).get(actorId, submissionId));
  }
  return await analyticsRpc<boolean>("can_inspect_teacher_progress_submission", {
    p_submission_id: submissionId,
  }) === true;
}
