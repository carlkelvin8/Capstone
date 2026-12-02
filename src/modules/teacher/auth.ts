import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";

export function assertTeacherAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "teacher" && role !== "admin") {
    throw new AppError("FORBIDDEN", "Teacher privileges are required.");
  }
}
