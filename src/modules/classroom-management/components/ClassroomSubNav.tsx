"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/shared/utils/cn";
import { CLASSROOM_ROUTES } from "../routes";

interface ClassroomSubNavProps {
  classroomId: string;
}

export function ClassroomSubNav({ classroomId }: ClassroomSubNavProps) {
  const pathname = usePathname();

  const items = [
    {href: `/teacher/classes/${classroomId}/announcements`, label: "Announcements & Goals"},
    { href: CLASSROOM_ROUTES.detail(classroomId), label: "Details" },
    { href: CLASSROOM_ROUTES.students(classroomId), label: "Students" },
    { href: CLASSROOM_ROUTES.attendance(classroomId), label: "Attendance" },
    { href: CLASSROOM_ROUTES.assignments(classroomId), label: "Assignments" },
    { href: CLASSROOM_ROUTES.progress(classroomId), label: "Progress" },
  ];

  return (
    <nav
      aria-label="Classroom sections"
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
