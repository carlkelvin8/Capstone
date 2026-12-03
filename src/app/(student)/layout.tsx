import type { ReactNode } from "react";
import { AppShell, type NavItem } from "@/shared/ui/app-shell";
import { requireRole } from "@/modules/authentication/auth";
import { logoutAction } from "@/modules/authentication/service";
import { STUDENT_ROUTES } from "@/modules/student/routes";
import "@/shared/ui/rpg.css";

const STUDENT_NAV: NavItem[] = [
  { href: STUDENT_ROUTES.home, label: "Home" },
  { href: "/student/modules", label: "Modules" },
  { href: STUDENT_ROUTES.worlds, label: "Play" },
  { href: STUDENT_ROUTES.skyRun, label: "Sky Run" },
  { href: STUDENT_ROUTES.openWorld, label: "Open World" },
  { href: "/student/characters", label: "Hero" },
  { href: STUDENT_ROUTES.progress, label: "My Progress" },
];

export default async function StudentLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireRole(["student"]);

  return (
    <AppShell
      portalLabel="Student"
      userDisplayName={session.profile.full_name}
      userRole={session.profile.role}
      navItems={STUDENT_NAV}
      onSignOutAction={logoutAction}
    >
      {children}
    </AppShell>
  );
}
