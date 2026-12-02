import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";

export function assertClassroomManageAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "teacher" && role !== "admin") {
    throw new AppError(
      "FORBIDDEN",
      "Only teachers and administrators can manage classrooms."
    );
  }
}

export function assertClassroomJoinAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "student") {
    throw new AppError("FORBIDDEN", "Only students can join classrooms via code.");
  }
}

export function assertTeacherOwnsClassroom(
  actorId: string,
  classroomTeacherId: string,
  actorRole: UserRole | null
): void {
  assertClassroomManageAccess(actorRole);
  if (actorRole !== "admin" && actorId !== classroomTeacherId) {
    throw new AppError(
      "FORBIDDEN",
      "You are not authorized to access this classroom or its student records."
    );
  }
}

export function assertTeacherEnrollmentAuthorized(
  allowTeacherEnrollment: boolean,
  actorRole: UserRole | null
): void {
  assertClassroomManageAccess(actorRole);
  if (actorRole !== "admin" && !allowTeacherEnrollment) {
    throw new AppError(
      "FORBIDDEN",
      "Student enrollment management is not enabled for this classroom. Contact an administrator."
    );
  }
}
