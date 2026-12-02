import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";

export function assertStudentAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "student") {
    throw new AppError("FORBIDDEN", "Student access is required.");
  }
}

export function assertStudentWorldAuthorized(params: {
  worldIsActive: boolean;
  worldSubjectId: string | null;
  enrolledSubjectIds: Set<string>;
  assignedWorldIds: Set<string>;
  worldId: string;
}): void {
  if (!params.worldIsActive) {
    throw new AppError("FORBIDDEN", "This learning world is not currently active.");
  }

  // General worlds (no specific subject) are available to enrolled students
  if (!params.worldSubjectId) {
    return;
  }

  const hasSubjectAccess = params.enrolledSubjectIds.has(params.worldSubjectId);
  const hasAssignedAccess = params.assignedWorldIds.has(params.worldId);

  if (!hasSubjectAccess && !hasAssignedAccess) {
    throw new AppError(
      "FORBIDDEN",
      "You are not enrolled in a classroom authorized for this learning world."
    );
  }
}
