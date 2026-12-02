import { isSupabaseConfigured } from "@/shared/config/env";
import type { UserRole } from "@/shared/supabase/types";
import { assertTeacherAccess } from "./auth";
import {
  fetchTeacherWorkspaceSummary,
  type TeacherWorkspaceSummary,
} from "./db";

export async function getTeacherWorkspaceSummary(
  teacherId: string,
  role: UserRole | null
): Promise<TeacherWorkspaceSummary> {
  assertTeacherAccess(role);
  if (!isSupabaseConfigured()) {
    return {
      assignedClassesCount: 0,
      enrolledStudentsCount: 0,
      publishedContentCount: 0,
      averageAssessmentPercent: null,
      recentActivity: [],
    };
  }
  return fetchTeacherWorkspaceSummary(teacherId);
}
