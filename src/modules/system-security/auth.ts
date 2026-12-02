import { AppError } from "@/shared/errors/app-error";
import type { UserRole } from "@/shared/supabase/types";

export function assertSecurityAuditReadAccess(role: UserRole | null): void {
  if (!role) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (role !== "admin") {
    throw new AppError(
      "FORBIDDEN",
      "Only administrators can view system security audit logs."
    );
  }
}

export function getRoleHomeRoute(role: UserRole): string {
  switch (role) {
    case "admin":
      return "/admin/overview";
    case "teacher":
      return "/teacher/overview";
    case "student":
      return "/student/home";
  }
}

export function isRouteAllowedForRole(pathname: string, role: UserRole): boolean {
  if (pathname.startsWith("/admin")) {
    return role === "admin";
  }
  if (pathname.startsWith("/teacher")) {
    return role === "teacher";
  }
  if (pathname.startsWith("/student")) {
    return role === "student";
  }
  return true;
}
