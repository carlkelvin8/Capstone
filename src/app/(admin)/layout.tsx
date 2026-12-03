import type { ReactNode } from "react";
import { AppShell, type NavItem } from "@/shared/ui/app-shell";
import { requireRole } from "@/modules/authentication/auth";
import { logoutAction } from "@/modules/authentication/service";
import { ADMIN_ROUTES } from "@/modules/administrator/routes";

const ADMIN_NAV: NavItem[] = [
  { href: ADMIN_ROUTES.overview, label: "Overview", icon: "overview" },
  { href: ADMIN_ROUTES.users, label: "Users", icon: "users" },
  { href: ADMIN_ROUTES.academics, label: "Academics", icon: "academics" },
  { href: ADMIN_ROUTES.system, label: "System", icon: "system" },
];

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireRole(["admin"]);

  return (
    <AppShell
      portalLabel="Administrator"
      userDisplayName={session.profile.full_name}
      userRole={session.profile.role}
      navItems={ADMIN_NAV}
      layout="sidebar"
      onSignOutAction={logoutAction}
    >
      {children}
    </AppShell>
  );
}
