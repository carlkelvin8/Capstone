import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";

export function assertAcademicReadAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
}

export function assertAcademicWriteAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "admin") {
    throw new AppError(
      "FORBIDDEN",
      "Only administrators can modify academic grade levels, subjects, classes, or game worlds."
    );
  }
}

export function assertAuthorizedTeacherRole(role: UserRole | null): void {
  if (role !== "teacher" && role !== "admin") {
    throw new AppError(
      "VALIDATION_ERROR",
      "Assigned classroom instructor must hold a teacher or administrator role."
    );
  }
}
