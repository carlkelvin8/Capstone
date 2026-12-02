import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";

export function assertCharacterSelectionReadAccess(
  role: UserRole | null,
  actorId?: string,
  targetStudentId?: string
): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (
    role === "student" &&
    actorId &&
    targetStudentId &&
    actorId !== targetStudentId
  ) {
    throw new AppError(
      "FORBIDDEN",
      "Students can only inspect their own character selection."
    );
  }
}

export function assertStudentCharacterMutationAccess(
  role: UserRole | null,
  actorId: string,
  targetStudentId: string
): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "student" || actorId !== targetStudentId) {
    throw new AppError(
      "FORBIDDEN",
      "Students may only modify their own character selection."
    );
  }
}

export function assertCharacterSwitchAllowed(
  hasActiveAssessmentSession: boolean
): void {
  if (hasActiveAssessmentSession) {
    throw new AppError(
      "FORBIDDEN",
      "Finish or exit your active boss assessment before switching characters."
    );
  }
}

export function assertCharacterDefinitionAdminAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "admin") {
    throw new AppError(
      "FORBIDDEN",
      "Only administrators can modify playable character definitions."
    );
  }
}
