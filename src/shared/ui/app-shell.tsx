"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ChevronDown, LogOut, Settings, User } from "lucide-react";
import { cn } from "@/shared/utils/cn";
import { Button } from "./button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./dropdown-menu";

export interface NavItem {
  href: string;
  label: string;
}

interface AppShellProps {
  portalLabel: string;
  userDisplayName: string;
  userRole: string;
  navItems: NavItem[];
  layout?: "topbar" | "sidebar";
  onSignOutAction?: () => Promise<void>;
  children: ReactNode;
}

export function AppShell({
  portalLabel,
  userDisplayName,
  userRole,
  navItems,
  layout = "topbar",
  onSignOutAction,
  children,
}: AppShellProps) {
  const pathname = usePathname();

  function isNavActive(href: string) {
    return (
      pathname === href ||
      (href !== navItems[0]?.href && pathname.startsWith(`${href}/`))
    );
  }

  const profileMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-label="Open profile menu"
          className="gap-2"
        >
          <User className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <span className="max-w-[140px] truncate">{userDisplayName}</span>
          <ChevronDown
            className="h-3.5 w-3.5 text-muted-foreground"
            aria-hidden="true"
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <div className="px-2 py-1.5">
          <p className="text-sm font-medium leading-none">{userDisplayName}</p>
          <p className="mt-1 text-xs text-muted-foreground capitalize">
            {userRole}
          </p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/account" className="flex w-full items-center gap-2">
            <Settings className="h-4 w-4" aria-hidden="true" />
            <span>Account settings</span>
          </Link>
        </DropdownMenuItem>
        {onSignOutAction ? (
          <>
            <DropdownMenuSeparator />
            <form action={onSignOutAction} className="w-full">
              <button
                type="submit"
                className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-destructive hover:bg-accent"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </form>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  if (layout === "sidebar") {
    return (
      <div className="flex min-h-screen bg-background text-foreground">
        <aside
          aria-label={`${portalLabel} sidebar`}
          className="hidden md:flex w-56 shrink-0 flex-col border-r bg-background"
        >
          <div className="flex h-14 items-center border-b px-4">
            <Link
              href={navItems[0]?.href ?? "/"}
              className="text-sm font-semibold tracking-tight"
            >
              QuestLearn{" "}
              <span className="text-muted-foreground">/ {portalLabel}</span>
            </Link>
          </div>
          <nav
            aria-label={`${portalLabel} navigation`}
            className="flex flex-1 flex-col gap-1 p-3"
          >
            {navItems.map((item) => {
              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-md px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b bg-background">
            <div className="flex h-14 items-center justify-between px-4 sm:px-6">
              <div className="md:hidden">
                <Link
                  href={navItems[0]?.href ?? "/"}
                  className="text-sm font-semibold tracking-tight"
                >
                  QuestLearn{" "}
                  <span className="text-muted-foreground">/ {portalLabel}</span>
                </Link>
              </div>
              <div className="hidden md:block" />
              {profileMenu}
            </div>
            <nav
              aria-label={`${portalLabel} mobile navigation`}
              className="flex md:hidden items-center gap-1 overflow-x-auto border-t px-4 py-2"
            >
              {navItems.map((item) => {
                const active = isNavActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "shrink-0 rounded-md px-3 py-1 text-xs font-medium transition-colors",
                      active
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
            {children}
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b bg-background">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href={navItems[0]?.href ?? "/"}
              className="text-sm font-semibold tracking-tight"
            >
              QuestLearn{" "}
              <span className="text-muted-foreground">/ {portalLabel}</span>
            </Link>
            <nav
              aria-label={`${portalLabel} navigation`}
              className="hidden md:flex items-center gap-1"
            >
              {navItems.map((item) => {
                const active = isNavActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          {profileMenu}
        </div>

        <nav
          aria-label={`${portalLabel} mobile navigation`}
          className="flex md:hidden items-center gap-1 overflow-x-auto border-t px-4 py-2"
        >
          {navItems.map((item) => {
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "shrink-0 rounded-md px-3 py-1 text-xs font-medium transition-colors",
                  active
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
