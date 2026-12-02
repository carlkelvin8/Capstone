import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";

export function assertAssessmentReadAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
}

export function assertAssessmentAuthorAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "teacher" && role !== "admin") {
    throw new AppError(
      "FORBIDDEN",
      "Only teachers and administrators can author assessments."
    );
  }
}

export function assertStudentAssessmentAttemptAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "student") {
    throw new AppError(
      "FORBIDDEN",
      "Only students can start or submit verified assessment attempts."
    );
  }
}

export function assertAssessmentSessionOwnership(
  sessionStudentId: string,
  actorId: string,
  actorRole: UserRole | null
): void {
  if (!actorRole) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (sessionStudentId !== actorId && actorRole !== "admin") {
    throw new AppError(
      "FORBIDDEN",
      "You are not authorized to access this assessment session."
    );
  }
}
