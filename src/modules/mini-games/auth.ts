import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";

export function assertMiniGamePlayAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
}

export function assertMiniGameAuthorAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "teacher" && role !== "admin") {
    throw new AppError(
      "FORBIDDEN",
      "Only teachers and administrators can configure mini-games."
    );
  }
}
