"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  BookOpenCheck,
  ChevronDown,
  Compass,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  TrendingUp,
  User,
  Users,
} from "lucide-react";
import { cn } from "@/shared/utils/cn";
import { Button } from "./button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./dropdown-menu";

export type NavIconKey =
  | "overview"
  | "classes"
  | "content"
  | "progress"
  | "users"
  | "academics"
  | "system";

export interface NavItem {
  href: string;
  label: string;
  icon?: NavIconKey;
}

function renderNavIcon(icon?: NavIconKey) {
  const cls = "h-4 w-4 shrink-0";
  switch (icon) {
    case "overview":
      return <LayoutDashboard className={cls} aria-hidden="true" />;
    case "classes":
      return <GraduationCap className={cls} aria-hidden="true" />;
    case "content":
      return <BookOpenCheck className={cls} aria-hidden="true" />;
    case "progress":
      return <TrendingUp className={cls} aria-hidden="true" />;
    case "users":
      return <Users className={cls} aria-hidden="true" />;
    case "academics":
      return <Layers className={cls} aria-hidden="true" />;
    case "system":
      return <ShieldCheck className={cls} aria-hidden="true" />;
    default:
      return <Compass className={cls} aria-hidden="true" />;
  }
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
      <div className="flex min-h-screen bg-muted/20 text-foreground">
        <aside
          aria-label={`${portalLabel} sidebar`}
          className="flex w-60 shrink-0 flex-col border-r border-slate-800/80 bg-slate-950 text-slate-100"
        >
          <div className="flex h-14 items-center justify-between border-b border-slate-800/80 px-4">
            <Link
              href={navItems[0]?.href ?? "/"}
              className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-white"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400 ring-1 ring-sky-400/30">
                <Compass className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>QuestLearn</span>
            </Link>
            <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
              {portalLabel}
            </span>
          </div>

          <div className="px-4 pt-4 pb-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Workspace
            </p>
          </div>

          <nav
            aria-label={`${portalLabel} navigation`}
            className="flex flex-1 flex-col gap-1 px-3 py-1.5"
          >
            {navItems.map((item) => {
              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/25"
                      : "text-slate-300 hover:bg-slate-900 hover:text-white"
                  )}
                >
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-sky-400"
                    />
                  ) : null}
                  {renderNavIcon(item.icon)}
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-slate-800/80 p-3">
            <div className="flex items-center gap-2.5 rounded-lg bg-slate-900/90 px-3 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-xs font-semibold text-sky-300">
                {userDisplayName.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">
                  {userDisplayName}
                </p>
                <p className="truncate text-[11px] capitalize text-slate-400">
                  {userRole}
                </p>
              </div>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="border-b bg-background">
            <div className="flex h-14 items-center justify-between px-5 sm:px-6">
              <p className="text-xs font-medium text-muted-foreground">
                {portalLabel} Portal
              </p>
              {profileMenu}
            </div>
          </header>
          <main className="w-full flex-1 px-5 py-5 sm:px-7">
            {children}
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className={`${userRole === "student" ? "rpg-app" : ""} flex min-h-screen flex-col bg-background text-foreground`}>
      <header className="border-b bg-background">
        <div className="flex h-14 w-full items-center justify-between px-4 sm:px-7">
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

      <main key={pathname} className="rpg-route-content w-full flex-1 px-4 py-5 sm:px-7">{children}</main>
    </div>
  );
}
