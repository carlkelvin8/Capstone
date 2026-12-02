import type { ReactNode } from "react";
import { AppShell, type NavItem } from "@/shared/ui/app-shell";
import { requireRole } from "@/modules/authentication/auth";
import { logoutAction } from "@/modules/authentication/service";
import { TEACHER_ROUTES } from "@/modules/teacher/routes";

const TEACHER_NAV: NavItem[] = [
  { href: TEACHER_ROUTES.overview, label: "Overview" },
  { href: TEACHER_ROUTES.classes, label: "My Classes" },
  { href: TEACHER_ROUTES.content, label: "Learning Content" },
  { href: TEACHER_ROUTES.progress, label: "Student Progress" },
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
      navItems={TEACHER_NAV}
      layout="sidebar"
      onSignOutAction={logoutAction}
    >
      {children}
    </AppShell>
  );
}
