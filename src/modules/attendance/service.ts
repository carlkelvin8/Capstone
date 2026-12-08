import { cache } from "react";
import { assertTeacherOwnsClassroom } from "@/modules/classroom-management/auth";
import { fetchTeacherClassroomById } from "@/modules/classroom-management/db";
import { assertStudentAccess } from "@/modules/student/auth";
import { AppError } from "@/shared/errors/app-error";
import { assertDistributedRateLimit } from "@/modules/authentication/rate-limit";
import type { UserRole } from "@/shared/supabase/types";
import {
  attendanceDateSchema,
  attendanceReportCursorSchema,
  attendanceReportFilterSchema,
  type AttendanceReportFilters,
} from "./schemas";
import {
  listClassAttendance,
  listClassStudents,
  listAttendanceCorrectionHistory,
  listAttendanceReportRows,
  listTeacherAttendanceClassrooms,
  listStudentAttendance,
  type AttendanceRecord,
  type AttendanceCorrection,
  type AttendanceReportRow,
  type AttendancePage,
  type AttendanceSummary,
  type AttendanceReportClassroom,
  type AttendanceStudent,
  type StudentAttendanceRecord,
} from "./db";

export async function getTeacherAttendance(
  actorId: string,
  actorRole: UserRole | null,
  classroomId: string,
  rawDate: string
): Promise<{
  classroom: { id: string; name: string; teacher_id: string };
  date: string;
  students: AttendanceStudent[];
  records: AttendanceRecord[];
  corrections: AttendanceCorrection[];
}> {
  const parsedDate = attendanceDateSchema.safeParse(rawDate);
  if (!parsedDate.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsedDate.error.issues[0]?.message ?? "Invalid attendance date."
    );
  }
  const date = parsedDate.data;
  const classroom = await fetchTeacherClassroomById(classroomId);
  if (!classroom) throw new AppError("NOT_FOUND", "Classroom not found.");
  assertTeacherOwnsClassroom(actorId, classroom.teacher_id, actorRole);

  const [students, records] = await Promise.all([
    listClassStudents(classroomId),
    listClassAttendance(classroomId, date),
  ]);
  const corrections = await listAttendanceCorrectionHistory(records.map((record) => record.id));
  return {
    classroom: { id: classroom.id, name: classroom.name, teacher_id: classroom.teacher_id },
    date,
    students,
    records,
    corrections,
  };
}

export interface TeacherAttendanceReport {
  filters: AttendanceReportFilters;
  classrooms: AttendanceReportClassroom[];
  rows: AttendanceReportRow[];
  summary: AttendanceSummary;
  nextCursor: string | null;
}

// React's request-scoped cache deduplicates identical report reads during a
// single server render without retaining student data across users or requests.
const loadTeacherAttendanceReport = cache(async (
  actorId: string,
  actorRole: "teacher" | "admin",
  classroomId: string | undefined,
  fromDate: string,
  toDate: string,
  cursor: string | undefined
): Promise<TeacherAttendanceReport> => {
  const classrooms = await listTeacherAttendanceClassrooms(actorId, actorRole);
  const allowedIds = new Set(classrooms.map((classroom) => classroom.id));
  if (classroomId && !allowedIds.has(classroomId)) {
    throw new AppError("FORBIDDEN", "You can only report attendance from your own classes.");
  }

  const classroomIds = classroomId ? [classroomId] : classrooms.map((classroom) => classroom.id);
  const page = classroomIds.length > 0
    ? await listAttendanceReportRows(classroomIds, fromDate, toDate, cursor, 50)
    : {
        rows: [],
        summary: { recordCount: 0, presentCount: 0, lateCount: 0, absentCount: 0, excusedCount: 0 },
        nextCursor: null,
      };
  return {
    filters: { classroomId, fromDate, toDate },
    classrooms,
    rows: page.rows,
    summary: page.summary,
    nextCursor: page.nextCursor,
  };
});

export async function getTeacherAttendanceReport(
  actorId: string,
  actorRole: UserRole | null,
  rawFilters: unknown,
  rawCursor?: unknown
): Promise<TeacherAttendanceReport> {
  if (!actorRole) throw new AppError("UNAUTHORIZED", "Sign in to view attendance reports.");
  if (actorRole !== "teacher" && actorRole !== "admin") {
    throw new AppError("FORBIDDEN", "Only teachers and administrators can access attendance reports.");
  }

  const parsed = attendanceReportFilterSchema.safeParse(rawFilters);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Check the report filters.");
  }
  if (Array.isArray(rawCursor)) {
    throw new AppError("VALIDATION_ERROR", "The report page cursor can only be provided once.");
  }
  const parsedCursor = attendanceReportCursorSchema.safeParse(rawCursor);
  if (!parsedCursor.success) {
    throw new AppError("VALIDATION_ERROR", "The report page cursor is invalid. Restart from the first page.");
  }

  await assertDistributedRateLimit("teacher-attendance-report", actorId, {
    maxAttempts: 60,
    windowMs: 60_000,
  });

  return loadTeacherAttendanceReport(
    actorId,
    actorRole,
    parsed.data.classroomId,
    parsed.data.fromDate,
    parsed.data.toDate,
    parsedCursor.data
  );
}

export async function getStudentAttendance(
  studentId: string,
  role: UserRole | null,
  rawCursor?: unknown
): Promise<AttendancePage<StudentAttendanceRecord>> {
  assertStudentAccess(role);
  const parsedCursor = attendanceReportCursorSchema.safeParse(rawCursor);
  if (!parsedCursor.success) {
    throw new AppError("VALIDATION_ERROR", "The attendance page cursor is invalid. Restart from the first page.");
  }
  return listStudentAttendance(studentId, parsedCursor.data);
}

export function assertAttendanceStudentsEnrolled(
  requestedIds: string[],
  enrolledIds: Set<string>
): void {
  const invalid = requestedIds.some((studentId) => !enrolledIds.has(studentId));
  if (invalid) {
    throw new AppError("FORBIDDEN", "Attendance can only be recorded for students enrolled in this class.");
  }
}
