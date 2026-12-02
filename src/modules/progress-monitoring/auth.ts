import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";

export function assertProgressReadAccess(
  role: UserRole | null,
  targetStudentId?: string,
  actorId?: string
): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role === "student" && targetStudentId && targetStudentId !== actorId) {
    throw new AppError(
      "FORBIDDEN",
      "Students can only view their own progress records."
    );
  }
}

export function assertTeacherAnalyticsAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "teacher" && role !== "admin") {
    throw new AppError(
      "FORBIDDEN",
      "Only authorized teachers and administrators can access classroom progress analytics."
    );
  }
}

export function assertStudentAnalyticsAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "student") {
    throw new AppError(
      "FORBIDDEN",
      "Student progress views are restricted to authenticated students."
    );
  }
}

export function assertTeacherClassroomScope(
  actorId: string,
  classroomTeacherId: string,
  actorRole: UserRole | null
): void {
  assertTeacherAnalyticsAccess(actorRole);
  if (actorRole !== "admin" && actorId !== classroomTeacherId) {
    throw new AppError(
      "FORBIDDEN",
      "You are not authorized to view analytics for a classroom you do not teach."
    );
  }
}

export function assertTeacherAuthorizedForStudent(
  actorRole: UserRole | null,
  sharedClassroomsCount: number
): void {
  assertTeacherAnalyticsAccess(actorRole);
  if (actorRole !== "admin" && sharedClassroomsCount <= 0) {
    throw new AppError(
      "FORBIDDEN",
      "You can only inspect progress for students enrolled in your assigned classrooms."
    );
  }
}

export function assertStudentEnrolledInSubject(
  enrolledSubjectIds: ReadonlySet<string>,
  subjectId: string
): void {
  if (!enrolledSubjectIds.has(subjectId)) {
    throw new AppError(
      "FORBIDDEN",
      "You are not enrolled in a classroom for this subject."
    );
  }
}
