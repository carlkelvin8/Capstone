"use server";

import { revalidatePath } from "next/cache";
import { getCurrentSession } from "@/modules/authentication/auth";
import { assertTeacherOwnsClassroom } from "@/modules/classroom-management/auth";
import { fetchTeacherClassroomById } from "@/modules/classroom-management/db";
import { recordSecurityEvent } from "@/modules/system-security/service";
import { AppError, errResult, okResult, type ActionResult } from "@/shared/errors/app-error";
import { listClassAttendance, listClassStudents, upsertClassAttendance } from "./db";
import { saveAttendanceSchema } from "./schemas";
import { assertAttendanceStudentsEnrolled } from "./service";

export interface SaveAttendanceResult {
  savedCount: number;
  correctedCount: number;
  entries: Array<{ studentId: string; status: string; note: string; correctionReason: string }>;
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

    const existingRecords = await listClassAttendance(classroom.id, parsed.data.attendanceDate);
    const existingByStudent = new Map(existingRecords.map((record) => [record.student_id, record]));
    let correctedCount = 0;
    const rowsToSave = parsed.data.entries.flatMap((entry) => {
      const existing = existingByStudent.get(entry.studentId);
      const changed = Boolean(existing && (existing.status !== entry.status || existing.note !== entry.note));
      if (changed && entry.correctionReason.trim().length < 5) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Add a correction reason of at least 5 characters before changing a saved attendance record."
        );
      }
      if (changed) correctedCount += 1;
      if (existing && !changed) return [];
      return [{
        classroom_id: classroom.id,
        student_id: entry.studentId,
        attendance_date: parsed.data.attendanceDate,
        status: entry.status,
        note: entry.note,
        marked_by: session.userId,
        correction_reason: changed ? entry.correctionReason.trim() : null,
      }];
    });

    if (rowsToSave.length > 0) {
      await upsertClassAttendance(rowsToSave);
    }

    let auditWarning = false;
    try {
      await recordSecurityEvent({
        actorId: session.userId,
        action: "CLASS_ATTENDANCE_SAVED",
        resourceType: "classroom",
        resourceId: classroom.id,
        metadata: {
          attendanceDate: parsed.data.attendanceDate,
          recordCount: parsed.data.entries.length,
          correctedCount,
        },
      });
    } catch {
      auditWarning = true;
    }

    revalidatePath(`/teacher/classes/${classroom.id}/attendance`);
    revalidatePath("/teacher/attendance");
    revalidatePath("/student/attendance");
    return okResult({
      savedCount: parsed.data.entries.length,
      correctedCount,
      entries: parsed.data.entries.map(({ studentId, status, note, correctionReason }) => ({
        studentId,
        status,
        note,
        correctionReason,
      })),
      auditWarning,
    });
  } catch (error) {
    return errResult(error);
  }
}
