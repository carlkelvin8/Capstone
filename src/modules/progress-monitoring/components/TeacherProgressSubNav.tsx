"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/shared/utils/cn";
import { PROGRESS_MONITORING_ROUTES } from "../routes";

export function TeacherProgressSubNav() {
  const pathname = usePathname();
  const items = [
    {
      href: PROGRESS_MONITORING_ROUTES.teacherIndex,
      label: "Class & Student Overview",
    },
    {
      href: PROGRESS_MONITORING_ROUTES.teacherAssessments,
      label: "Assessment Analysis",
    },
  ];

  return (
    <nav
      aria-label="Teacher analytics sections"
      className="flex items-center gap-1 border-b pb-3 overflow-x-auto"
    >
      {items.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "shrink-0 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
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
  );
}
