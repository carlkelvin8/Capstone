import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";

export function assertGameWorldAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "student" && role !== "teacher" && role !== "admin") {
    throw new AppError("FORBIDDEN", "Invalid role for game world access.");
  }
}
