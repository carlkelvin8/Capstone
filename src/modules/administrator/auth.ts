import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";

export function assertAdminAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "admin") {
    throw new AppError("FORBIDDEN", "Administrator privileges are required.");
  }
}

export function assertNotSelfAccountAction(
  actorId: string,
  targetUserId: string,
  message: string
): void {
  if (actorId === targetUserId) {
    throw new AppError("FORBIDDEN", message);
  }
}
