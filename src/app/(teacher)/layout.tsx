import type { ReactNode } from "react";
import { AppShell, type NavItem } from "@/shared/ui/app-shell";
import { requireRole } from "@/modules/authentication/auth";
import { logoutAction } from "@/modules/authentication/service";
import { TEACHER_ROUTES } from "@/modules/teacher/routes";

const TEACHER_NAV: NavItem[] = [
  { href: TEACHER_ROUTES.overview, label: "Overview", icon: "overview" },
  { href: TEACHER_ROUTES.classes, label: "My Classes", icon: "classes" },
  { href: TEACHER_ROUTES.attendance, label: "Attendance", icon: "attendance" },
  { href: TEACHER_ROUTES.content, label: "Learning Content", icon: "content" },
  { href: TEACHER_ROUTES.progress, label: "Student Progress", icon: "progress" },
];

export default async function TeacherLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireRole(["teacher", "admin"]);

  return (
    <AppShell
      portalLabel="Teacher"
      userDisplayName={session.profile.full_name}
      userRole={session.profile.role}
      navItems={session.profile.role === "admin"
        ? [{ href: "/admin/content", label: "Admin Content", icon: "content" }, ...TEACHER_NAV.filter((item) => item.href !== TEACHER_ROUTES.attendance)]
        : TEACHER_NAV}
      layout="sidebar"
      onSignOutAction={logoutAction}
    >
      {children}
    </AppShell>
  );
}
