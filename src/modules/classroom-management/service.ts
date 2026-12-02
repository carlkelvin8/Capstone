import { isSupabaseConfigured } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import type { ClassroomRow, ProfileRow, UserRole } from "@/shared/supabase/types";
import {
  assertClassroomManageAccess,
  assertTeacherOwnsClassroom,
} from "./auth";
import {
  fetchAssignableContentOptions,
  fetchClassroomAssignments,
  fetchClassroomProgressSummary,
  fetchTeacherClassroomById,
  listActiveStudentsForEnrollment,
  listTeacherClassrooms,
  queryClassroomStudentsPaginated,
  queryTeacherClassroomsPaginated,
  type ClassroomAssignmentRecord,
  type ClassroomStudentProgressRow,
  type TeacherClassroomRecord,
} from "./db";
import {
  classStudentFilterSchema,
  teacherClassFilterSchema,
  type ClassStudentFilterInput,
  type TeacherClassFilterInput,
} from "./schemas";

export async function getTeacherClassrooms(
  teacherId: string,
  role: UserRole | null
): Promise<ClassroomRow[]> {
  assertClassroomManageAccess(role);
  if (!isSupabaseConfigured()) {
    return [];
  }
  return listTeacherClassrooms(teacherId);
}

export async function getTeacherClassroomsPaginated(
  teacherId: string,
  role: UserRole | null,
  rawFilters: Partial<TeacherClassFilterInput>
): Promise<{
  classrooms: TeacherClassroomRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
}> {
  assertClassroomManageAccess(role);
  const filters = teacherClassFilterSchema.parse(rawFilters);
  if (!isSupabaseConfigured()) {
    return {
      classrooms: [],
      totalCount: 0,
      page: filters.page,
      pageSize: filters.pageSize,
    };
  }
  const result = await queryTeacherClassroomsPaginated(teacherId, filters);
  return {
    ...result,
    page: filters.page,
    pageSize: filters.pageSize,
  };
}

export async function getAuthorizedTeacherClassroom(
  actorId: string,
  actorRole: UserRole | null,
  classroomId: string
): Promise<TeacherClassroomRecord> {
  assertClassroomManageAccess(actorRole);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  const classroom = await fetchTeacherClassroomById(classroomId);
  if (!classroom) {
    throw new AppError("NOT_FOUND", "Classroom not found.");
  }

  assertTeacherOwnsClassroom(actorId, classroom.teacher_id, actorRole);
  return classroom;
}

export async function getAuthorizedClassroomStudents(
  actorId: string,
  actorRole: UserRole | null,
  classroomId: string,
  rawFilters: Partial<ClassStudentFilterInput>
): Promise<{
  classroom: TeacherClassroomRecord;
  students: ProfileRow[];
  availableStudents: ProfileRow[];
  totalCount: number;
  page: number;
  pageSize: number;
}> {
  const classroom = await getAuthorizedTeacherClassroom(
    actorId,
    actorRole,
    classroomId
  );
  const filters = classStudentFilterSchema.parse(rawFilters);

  const [roster, availableStudents] = await Promise.all([
    queryClassroomStudentsPaginated(classroomId, filters),
    classroom.allow_teacher_enrollment || actorRole === "admin"
      ? listActiveStudentsForEnrollment(classroomId)
      : Promise.resolve([]),
  ]);

  return {
    classroom,
    students: roster.students,
    availableStudents,
    totalCount: roster.totalCount,
    page: filters.page,
    pageSize: filters.pageSize,
  };
}

export async function getAuthorizedClassroomAssignments(
  actorId: string,
  actorRole: UserRole | null,
  classroomId: string
): Promise<{
  classroom: TeacherClassroomRecord;
  assignments: ClassroomAssignmentRecord[];
  options: {
    modules: Array<{ id: string; title: string }>;
    quests: Array<{ id: string; title: string }>;
    assessments: Array<{ id: string; title: string }>;
  };
}> {
  const classroom = await getAuthorizedTeacherClassroom(
    actorId,
    actorRole,
    classroomId
  );
  const [assignments, options] = await Promise.all([
    fetchClassroomAssignments(classroomId),
    fetchAssignableContentOptions(),
  ]);

  return { classroom, assignments, options };
}

export async function getAuthorizedClassroomProgress(
  actorId: string,
  actorRole: UserRole | null,
  classroomId: string
): Promise<{
  classroom: TeacherClassroomRecord;
  progressRows: ClassroomStudentProgressRow[];
}> {
  const classroom = await getAuthorizedTeacherClassroom(
    actorId,
    actorRole,
    classroomId
  );
  const progressRows = await fetchClassroomProgressSummary(classroomId);
  return { classroom, progressRows };
}
