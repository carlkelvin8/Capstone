import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/shared/utils/cn";

interface DashboardHeroProps {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
  aside?: ReactNode;
}

/** Professional gradient banner used at the top of portal overview pages. */
export function DashboardHero({
  eyebrow,
  title,
  description,
  actions,
  aside,
}: DashboardHeroProps) {
  return (
    <section className="relative overflow-hidden rounded-xl border-2 border-primary/20 bg-gradient-to-r from-sky-50 via-indigo-50/75 to-emerald-50/70 p-5 shadow-sm sm:p-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-primary/10 blur-3xl"
      />
      <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-2xl space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            {eyebrow}
          </p>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            {title}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
          {actions ? (
            <div className="flex flex-wrap items-center gap-2 pt-1.5">
              {actions}
            </div>
          ) : null}
        </div>
        {aside ? <div className="relative shrink-0">{aside}</div> : null}
      </div>
    </section>
  );
}

type Tone = "blue" | "green" | "amber" | "violet" | "rose";

const TONES: Record<Tone, { icon: string; bar: string }> = {
  blue: { icon: "bg-sky-500/12 text-sky-600", bar: "from-sky-500 to-cyan-400" },
  green: {
    icon: "bg-emerald-500/12 text-emerald-600",
    bar: "from-emerald-500 to-teal-400",
  },
  amber: {
    icon: "bg-amber-500/14 text-amber-600",
    bar: "from-amber-500 to-yellow-400",
  },
  violet: {
    icon: "bg-violet-500/12 text-violet-600",
    bar: "from-violet-500 to-fuchsia-400",
  },
  rose: {
    icon: "bg-rose-500/12 text-rose-600",
    bar: "from-rose-500 to-orange-400",
  },
};

interface StatCardProps {
  label: string;
  value: ReactNode;
  hint?: string;
  icon: ReactNode;
  tone?: Tone;
  href?: string;
  hrefLabel?: string;
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "blue",
  href,
  hrefLabel = "View",
}: StatCardProps) {
  const palette = TONES[tone];
  return (
    <div className="group relative overflow-hidden rounded-xl border bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
      <div
        aria-hidden="true"
        className={cn(
          "absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r",
          palette.bar
        )}
      />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold leading-none tracking-tight tabular-nums">
            {value}
          </p>
          {hint ? (
            <p className="text-xs text-muted-foreground">{hint}</p>
          ) : null}
        </div>
        <span
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
            palette.icon
          )}
          aria-hidden="true"
        >
          {icon}
        </span>
      </div>
      {href ? (
        <Link
          href={href}
          className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          {hrefLabel} <span aria-hidden="true">→</span>
        </Link>
      ) : null}
    </div>
  );
}

interface DashboardPanelProps {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function DashboardPanel({
  title,
  description,
  action,
  className,
  children,
}: DashboardPanelProps) {
  return (
    <section
      className={cn("rounded-xl border bg-card p-5 shadow-sm", className)}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
          {description ? (
            <p className="text-xs text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
