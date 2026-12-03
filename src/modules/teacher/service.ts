import { isSupabaseConfigured } from "@/shared/config/env";
import type { UserRole } from "@/shared/supabase/types";
import { assertTeacherAccess } from "./auth";
import {
  emptyTeacherWorkspaceSummary,
  fetchTeacherWorkspaceSummary,
  type TeacherWorkspaceSummary,
} from "./db";

export async function getTeacherWorkspaceSummary(
  teacherId: string,
  role: UserRole | null
): Promise<TeacherWorkspaceSummary> {
  assertTeacherAccess(role);
  if (!isSupabaseConfigured()) {
    return emptyTeacherWorkspaceSummary();
  }
  return fetchTeacherWorkspaceSummary(teacherId);
}
