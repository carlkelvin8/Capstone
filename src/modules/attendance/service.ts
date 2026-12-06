import { assertTeacherOwnsClassroom } from "@/modules/classroom-management/auth";
import { fetchTeacherClassroomById } from "@/modules/classroom-management/db";
import { assertStudentAccess } from "@/modules/student/auth";
import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";
import { attendanceDateSchema } from "./schemas";
import {
  listClassAttendance,
  listClassStudents,
  listStudentAttendance,
  type AttendanceRecord,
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
}> {
  const date = attendanceDateSchema.parse(rawDate);
  const classroom = await fetchTeacherClassroomById(classroomId);
  if (!classroom) throw new AppError("NOT_FOUND", "Classroom not found.");
  assertTeacherOwnsClassroom(actorId, classroom.teacher_id, actorRole);

  const [students, records] = await Promise.all([
    listClassStudents(classroomId),
    listClassAttendance(classroomId, date),
  ]);
  return {
    classroom: { id: classroom.id, name: classroom.name, teacher_id: classroom.teacher_id },
    date,
    students,
    records,
  };
}

export async function getStudentAttendance(
  studentId: string,
  role: UserRole | null
): Promise<StudentAttendanceRecord[]> {
  assertStudentAccess(role);
  return listStudentAttendance(studentId);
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
