import type { ReactNode } from "react";
import { AppShell, type NavItem } from "@/shared/ui/app-shell";
import { requireAuthenticatedSession } from "@/modules/authentication/auth";
import { logoutAction } from "@/modules/authentication/service";
import { getRoleHomeRoute } from "@/modules/system-security/auth";

export default async function AccountLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireAuthenticatedSession();
  const navItems: NavItem[] = [
    { href: getRoleHomeRoute(session.profile.role), label: "Portal Home" },
    { href: "/account", label: "Account Settings" },
  ];

  return (
    <AppShell
      portalLabel="Account"
      userDisplayName={session.profile.full_name}
      userRole={session.profile.role}
      navItems={navItems}
      onSignOutAction={logoutAction}
    >
      {children}
    </AppShell>
  );
}
