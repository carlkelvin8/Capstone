"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BookOpenCheck,
  CalendarDays,
  ChevronDown,
  Compass,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Settings,
  ShieldCheck,
  TrendingUp,
  User,
  Users,
} from "lucide-react";
import { cn } from "@/shared/utils/cn";
import { confirmLeavePage } from "./use-unsaved-changes-guard";
import { SaveConfirmation } from "./save-confirmation";
import { Button } from "./button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./dialog";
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
  | "attendance"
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
    case "attendance":
      return <CalendarDays className={cls} aria-hidden="true" />;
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
  const isWorldPlayer = userRole === "student" && /^\/student\/play\/[^/]+\/?$/.test(pathname);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const mobileNavRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const activeHref = navItems.find((item) =>
      pathname === item.href ||
      (item.href !== navItems[0]?.href && pathname.startsWith(`${item.href}/`))
    )?.href;
    const activeLink = activeHref
      ? [...(mobileNavRef.current?.querySelectorAll<HTMLElement>("a") ?? [])].find(
          (link) => link.getAttribute("href") === activeHref
        )
      : undefined;
    if (typeof activeLink?.scrollIntoView === "function") {
      activeLink.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [pathname, navItems]);

  async function handleConfirmSignOut() {
    if (!onSignOutAction || isSigningOut || !confirmLeavePage()) return;
    setIsSigningOut(true);

    const reducedMotion =
      typeof window !== "undefined" &&
      ((typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) ||
        /jsdom/i.test(navigator.userAgent));

    if (!reducedMotion) {
      await new Promise((resolve) => window.setTimeout(resolve, 480));
    }

    await onSignOutAction();
  }

  function isNavActive(href: string) {
    return (
      pathname === href ||
      (href !== navItems[0]?.href && pathname.startsWith(`${href}/`))
    );
  }

  function isNavCurrent(href: string) {
    return pathname === href;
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
          <span className="max-w-[104px] truncate sm:max-w-[140px]">{userDisplayName}</span>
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
            <DropdownMenuItem
              onSelect={(event) => {
                event.preventDefault();
                setSignOutConfirmOpen(true);
              }}
              className="flex cursor-pointer items-center gap-2 text-destructive focus:text-destructive"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign out</span>
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const signOutConfirmDialog = onSignOutAction ? (
    <>
      <Dialog
        open={signOutConfirmOpen}
        onOpenChange={(open) => {
          if (!isSigningOut) setSignOutConfirmOpen(open);
        }}
      >
        <DialogContent className="max-w-md border-border/80 bg-background p-6">
          <DialogHeader>
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-destructive/10 text-destructive ring-1 ring-destructive/20">
              <LogOut className="h-5 w-5" aria-hidden="true" />
            </div>
            <DialogTitle>Sign out of QuestLearn?</DialogTitle>
            <DialogDescription className="pt-1 leading-relaxed">
              You are currently signed in as{" "}
              <span className="font-medium text-foreground">
                {userDisplayName}
              </span>{" "}
              ({userRole}). Signing out will end your active session and return
              you to the login page.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={isSigningOut}
              onClick={() => setSignOutConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isSigningOut}
              onClick={handleConfirmSignOut}
              className="gap-2"
            >
              {isSigningOut ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Signing out...</span>
                </>
              ) : (
                <>
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Sign out</span>
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {isSigningOut ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[9400] grid place-items-center bg-slate-950/88 backdrop-blur-md transition-opacity duration-300"
        >
          <div className="flex flex-col items-center text-center">
            <div className="relative mb-4 grid h-16 w-16 place-items-center">
              <span className="absolute inset-0 animate-spin rounded-full border-2 border-dashed border-sky-400/50" />
              <span className="grid h-11 w-11 place-items-center rounded-xl border border-slate-700 bg-slate-900 text-sky-300 shadow-lg">
                <LogOut className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>
            <p className="text-base font-semibold text-white">
              Signing out safely
            </p>
            <p className="mt-1 text-xs text-slate-300">
              Closing your {portalLabel.toLowerCase()} session...
            </p>
          </div>
        </div>
      ) : null}
    </>
  ) : null;

  if (layout === "sidebar") {
    return (
      <div className="portal-shell flex min-h-screen flex-col bg-muted/20 text-foreground lg:flex-row">
        <a className="portal-skip-link" href="#main-content">
          Skip to main content
        </a>
        <aside
          aria-label={`${portalLabel} sidebar`}
          className="hidden w-60 shrink-0 flex-col border-r border-slate-800/80 bg-slate-950 text-slate-100 lg:flex"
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
                    "relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300",
                    active
                      ? "bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/25"
                      : "text-slate-300 hover:bg-slate-900 hover:text-white"
                  )}
                  aria-current={isNavCurrent(item.href) ? "page" : undefined}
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
            <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
              <Link
                href={navItems[0]?.href ?? "/"}
                className="min-w-0 truncate text-sm font-semibold tracking-tight lg:hidden"
              >
                QuestLearn <span className="font-normal text-muted-foreground">/ {portalLabel}</span>
              </Link>
              <p className="hidden text-xs font-medium text-muted-foreground lg:block">
                {portalLabel} Portal
              </p>
              {profileMenu}
            </div>
            <nav
              ref={mobileNavRef}
              aria-label={`${portalLabel} mobile navigation`}
              className="portal-mobile-nav flex items-center gap-1 overflow-x-auto border-t px-2 py-1.5 lg:hidden"
            >
              {navItems.map((item) => {
                const active = isNavActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "shrink-0 rounded-md px-3 py-2.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500",
                      active
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                    aria-current={isNavCurrent(item.href) ? "page" : undefined}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </header>
          <main id="main-content" tabIndex={-1} className="portal-main min-w-0 w-full flex-1 px-4 py-5 sm:px-7">
            {children}
          </main>
        </div>
        <SaveConfirmation />
        {signOutConfirmDialog}
      </div>
    );
  }

  return (
    <div className={`portal-shell ${userRole === "student" ? "rpg-app" : ""} ${isWorldPlayer ? "rpg-app--playing" : ""} flex min-h-screen flex-col bg-background text-foreground`}>
      <a className="portal-skip-link" href="#main-content">
        Skip to main content
      </a>
      <header hidden={isWorldPlayer} className="border-b bg-background">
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
                      "rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500",
                      active
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                    )}
                    aria-current={isNavCurrent(item.href) ? "page" : undefined}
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
          ref={mobileNavRef}
          aria-label={`${portalLabel} mobile navigation`}
          className="portal-mobile-nav flex md:hidden items-center gap-1 overflow-x-auto border-t px-2 py-1.5"
        >
          {navItems.map((item) => {
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "shrink-0 rounded-md px-3 py-2 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500",
                  active
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
                aria-current={isNavCurrent(item.href) ? "page" : undefined}
                data-active={active ? "true" : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main id="main-content" key={pathname} tabIndex={-1} className="portal-main rpg-route-content w-full flex-1 px-4 py-5 sm:px-7">{children}</main>
      <SaveConfirmation />
      {signOutConfirmDialog}
    </div>
  );
}
