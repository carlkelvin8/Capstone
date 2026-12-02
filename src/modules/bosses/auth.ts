import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";

export function assertBossAdminAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "admin") {
    throw new AppError(
      "FORBIDDEN",
      "Only administrators can manage boss character configurations."
    );
  }
}

export function assertBossSelectAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "admin" && role !== "teacher") {
    throw new AppError(
      "FORBIDDEN",
      "Only teachers and administrators can assign boss characters to assessments."
    );
  }
}
