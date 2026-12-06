"use server";

import { revalidatePath } from "next/cache";
import { getCurrentSession } from "@/modules/authentication/auth";
import { assertTeacherOwnsClassroom } from "@/modules/classroom-management/auth";
import { fetchTeacherClassroomById } from "@/modules/classroom-management/db";
import { recordSecurityEvent } from "@/modules/system-security/service";
import { AppError, errResult, okResult, type ActionResult } from "@/shared/errors/app-error";
import { listClassStudents, upsertClassAttendance } from "./db";
import { saveAttendanceSchema } from "./schemas";
import { assertAttendanceStudentsEnrolled } from "./service";

export interface SaveAttendanceResult {
  savedCount: number;
  entries: Array<{ studentId: string; status: string; note: string }>;
  auditWarning?: boolean;
}

export async function saveAttendanceAction(
  _previous: ActionResult<SaveAttendanceResult> | null,
  formData: FormData
): Promise<ActionResult<SaveAttendanceResult>> {
  try {
    const session = await getCurrentSession();
    if (!session) throw new AppError("UNAUTHORIZED", "Sign in to record attendance.");

    let rawEntries: unknown;
    try {
      rawEntries = JSON.parse(String(formData.get("entries") ?? ""));
    } catch {
      throw new AppError("VALIDATION_ERROR", "Attendance entries are invalid. Refresh and try again.");
    }

    const parsed = saveAttendanceSchema.safeParse({
      classroomId: formData.get("classroomId"),
      attendanceDate: formData.get("attendanceDate"),
      entries: rawEntries,
    });
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Check the attendance details.");
    }

    const classroom = await fetchTeacherClassroomById(parsed.data.classroomId);
    if (!classroom) throw new AppError("NOT_FOUND", "Classroom not found.");
    assertTeacherOwnsClassroom(session.userId, classroom.teacher_id, session.profile.role);

    const students = await listClassStudents(classroom.id);
    assertAttendanceStudentsEnrolled(
      parsed.data.entries.map((entry) => entry.studentId),
      new Set(students.map((student) => student.id))
    );

    await upsertClassAttendance(parsed.data.entries.map((entry) => ({
      classroom_id: classroom.id,
      student_id: entry.studentId,
      attendance_date: parsed.data.attendanceDate,
      status: entry.status,
      note: entry.note,
      marked_by: session.userId,
    })));

    let auditWarning = false;
    try {
      await recordSecurityEvent({
        actorId: session.userId,
        action: "CLASS_ATTENDANCE_SAVED",
        resourceType: "classroom",
        resourceId: classroom.id,
        metadata: { attendanceDate: parsed.data.attendanceDate, recordCount: parsed.data.entries.length },
      });
    } catch {
      auditWarning = true;
    }

    revalidatePath(`/teacher/classes/${classroom.id}/attendance`);
    revalidatePath("/student/attendance");
    return okResult({
      savedCount: parsed.data.entries.length,
      entries: parsed.data.entries,
      auditWarning,
    });
  } catch (error) {
    return errResult(error);
  }
}
