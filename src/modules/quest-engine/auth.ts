import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";

export function assertQuestReadAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
}

export function assertQuestAuthorAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "teacher" && role !== "admin") {
    throw new AppError(
      "FORBIDDEN",
      "Only teachers and administrators can create or edit quests."
    );
  }
}

export function assertStudentQuestEligibility(params: {
  actorRole: UserRole | null;
  questStatus: string;
  prerequisiteQuestId: string | null;
  completedQuestIds: ReadonlySet<string>;
  worldIsActive: boolean;
  worldSubjectId: string | null;
  enrolledSubjectIds: ReadonlySet<string>;
}): void {
  if (!params.actorRole) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (params.actorRole !== "student") {
    throw new AppError("FORBIDDEN", "Only students can progress through quests.");
  }
  if (params.questStatus !== "published") {
    throw new AppError("FORBIDDEN", "Unpublished quests are not accessible.");
  }
  if (!params.worldIsActive) {
    throw new AppError(
      "FORBIDDEN",
      "The world associated with this quest is inactive."
    );
  }
  if (
    params.worldSubjectId &&
    !params.enrolledSubjectIds.has(params.worldSubjectId)
  ) {
    throw new AppError(
      "FORBIDDEN",
      "You are not enrolled in a classroom authorized for this quest."
    );
  }
  if (
    params.prerequisiteQuestId &&
    !params.completedQuestIds.has(params.prerequisiteQuestId)
  ) {
    throw new AppError(
      "FORBIDDEN",
      "Complete the prerequisite quest before starting this quest."
    );
  }
}
