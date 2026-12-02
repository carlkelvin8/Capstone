import { isSupabaseConfigured } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import type { ProfileRow, UserRole } from "@/shared/supabase/types";
import { assertAcademicReadAccess, assertAcademicWriteAccess } from "./auth";
import {
  countAcademicDependencies,
  fetchAdminClassroomById,
  fetchGameWorldById,
  fetchGradeLevelById,
  fetchSubjectById,
  listAcademicCatalog,
  listProfilesByRole,
  queryAdminClassrooms,
  queryGameWorlds,
  queryGradeLevels,
  querySubjects,
  type ClassroomDetailRecord,
  type GameWorldRecord,
  type GradeLevelRecord,
  type SubjectRecord,
} from "./db";
import {
  classroomFilterSchema,
  gradeLevelFilterSchema,
  subjectFilterSchema,
  worldFilterSchema,
  type ClassroomFilterInput,
  type GradeLevelFilterInput,
  type SubjectFilterInput,
  type WorldFilterInput,
} from "./schemas";

export async function getAcademicCatalog(actorRole: UserRole | null) {
  assertAcademicReadAccess(actorRole);
  if (!isSupabaseConfigured()) {
    return { schoolYears: [], gradeLevels: [], subjects: [] };
  }
  return listAcademicCatalog();
}

export async function getFilteredGradeLevels(
  actorRole: UserRole | null,
  rawFilters: Partial<GradeLevelFilterInput> = {}
): Promise<GradeLevelRecord[]> {
  assertAcademicReadAccess(actorRole);
  const filters = gradeLevelFilterSchema.parse(rawFilters);
  if (!isSupabaseConfigured()) return [];
  return queryGradeLevels(filters);
}

export async function getGradeLevelDetail(
  actorRole: UserRole | null,
  id: string
): Promise<GradeLevelRecord> {
  assertAcademicReadAccess(actorRole);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }
  const record = await fetchGradeLevelById(id);
  if (!record) {
    throw new AppError("NOT_FOUND", "Grade level not found.");
  }
  return record;
}

export async function getFilteredSubjects(
  actorRole: UserRole | null,
  rawFilters: Partial<SubjectFilterInput> = {}
): Promise<SubjectRecord[]> {
  assertAcademicReadAccess(actorRole);
  const filters = subjectFilterSchema.parse(rawFilters);
  if (!isSupabaseConfigured()) return [];
  return querySubjects(filters);
}

export async function getSubjectDetail(
  actorRole: UserRole | null,
  id: string
): Promise<SubjectRecord> {
  assertAcademicReadAccess(actorRole);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }
  const record = await fetchSubjectById(id);
  if (!record) {
    throw new AppError("NOT_FOUND", "Subject not found.");
  }
  return record;
}

export async function getFilteredAdminClassrooms(
  actorRole: UserRole | null,
  rawFilters: Partial<ClassroomFilterInput> = {}
): Promise<ClassroomDetailRecord[]> {
  assertAcademicWriteAccess(actorRole);
  const filters = classroomFilterSchema.parse(rawFilters);
  if (!isSupabaseConfigured()) return [];
  return queryAdminClassrooms(filters);
}

export async function getAdminClassroomDetail(
  actorRole: UserRole | null,
  id: string
): Promise<{
  classroom: ClassroomDetailRecord;
  enrolledStudents: ProfileRow[];
  availableStudents: ProfileRow[];
}> {
  assertAcademicWriteAccess(actorRole);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  const [{ classroom, enrolledStudents }, allStudents] = await Promise.all([
    fetchAdminClassroomById(id),
    listProfilesByRole("student"),
  ]);

  if (!classroom) {
    throw new AppError("NOT_FOUND", "Classroom not found.");
  }

  const enrolledIds = new Set(enrolledStudents.map((s) => s.id));
  const availableStudents = allStudents.filter((s) => !enrolledIds.has(s.id));

  return { classroom, enrolledStudents, availableStudents };
}

export async function getClassroomFormOptions(actorRole: UserRole | null) {
  assertAcademicWriteAccess(actorRole);
  if (!isSupabaseConfigured()) {
    return {
      teachers: [],
      gradeLevels: [],
      subjects: [],
      schoolYears: [],
    };
  }

  const [teachers, catalog] = await Promise.all([
    listProfilesByRole("teacher"),
    listAcademicCatalog(),
  ]);

  return {
    teachers,
    gradeLevels: catalog.gradeLevels.filter((g) => g.is_active),
    subjects: catalog.subjects.filter((s) => s.is_active),
    schoolYears: catalog.schoolYears,
  };
}

export async function getFilteredGameWorlds(
  actorRole: UserRole | null,
  rawFilters: Partial<WorldFilterInput> = {}
): Promise<GameWorldRecord[]> {
  assertAcademicReadAccess(actorRole);
  const filters = worldFilterSchema.parse(rawFilters);
  if (!isSupabaseConfigured()) return [];
  return queryGameWorlds(filters);
}

export async function getGameWorldDetail(
  actorRole: UserRole | null,
  id: string
): Promise<GameWorldRecord> {
  assertAcademicReadAccess(actorRole);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }
  const record = await fetchGameWorldById(id);
  if (!record) {
    throw new AppError("NOT_FOUND", "Game world not found.");
  }
  return record;
}

export async function assertNoAcademicDependencies(
  resourceType: "grade_level" | "subject" | "classroom" | "world",
  id: string
): Promise<void> {
  const depCount = await countAcademicDependencies(resourceType, id);
  if (depCount > 0) {
    throw new AppError(
      "CONFLICT",
      `Cannot delete ${resourceType.replace("_", " ")} because ${depCount} dependent record(s) exist. Archive or deactivate it instead.`
    );
  }
}
