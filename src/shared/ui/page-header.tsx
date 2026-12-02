import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  description?: string;
  primaryAction?: ReactNode;
  secondaryMenu?: ReactNode;
}

export function PageHeader({
  title,
  description,
  primaryAction,
  secondaryMenu,
}: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {primaryAction || secondaryMenu ? (
        <div className="flex items-center gap-2">
          {secondaryMenu}
          {primaryAction}
        </div>
      ) : null}
    </div>
  );
}
