import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";

export function assertContentAuthorAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "teacher" && role !== "admin") {
    throw new AppError(
      "FORBIDDEN",
      "Only teachers and administrators can author learning content."
    );
  }
}

export function assertContentOwnership(
  actorId: string,
  ownerId: string | null,
  actorRole: UserRole | null
): void {
  assertContentAuthorAccess(actorRole);
  if (actorRole !== "admin" && ownerId !== actorId) {
    throw new AppError(
      "FORBIDDEN",
      "You are not authorized to access or modify another teacher's content."
    );
  }
}

export function assertPublishedForStudent(
  status: string,
  actorRole: UserRole | null
): void {
  if (actorRole === "student" && status !== "published") {
    throw new AppError(
      "FORBIDDEN",
      "Unpublished learning content is not accessible to students."
    );
  }
}
