import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";

export function assertRewardsReadAccess(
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
      "Students can only inspect their own XP ledger and achievements."
    );
  }
}

export function assertXpAwardAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "teacher" && role !== "admin") {
    throw new AppError(
      "FORBIDDEN",
      "Students cannot manually award or modify XP and achievement records."
    );
  }
}

export function assertGamificationAdminAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "admin") {
    throw new AppError(
      "FORBIDDEN",
      "Only administrators can modify reward limits, level thresholds, and badge policies."
    );
  }
}
