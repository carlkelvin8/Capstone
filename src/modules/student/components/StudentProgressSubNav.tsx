"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/shared/utils/cn";
import { STUDENT_ROUTES } from "../routes";

export function StudentProgressSubNav() {
  const pathname = usePathname();

  const items = [
    { href: STUDENT_ROUTES.progress, label: "Overview" },
    { href: STUDENT_ROUTES.assessments, label: "Assessment History" },
    { href: STUDENT_ROUTES.achievements, label: "Achievements" },
  ];

  return (
    <nav
      aria-label="Progress sections"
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
