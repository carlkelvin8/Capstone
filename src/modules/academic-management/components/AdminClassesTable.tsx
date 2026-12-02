"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MoreHorizontal } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { toggleClassroomArchiveAction } from "../actions";
import type { ClassroomDetailRecord } from "../db";
import { ACADEMIC_ROUTES } from "../routes";

interface AdminClassesTableProps {
  classrooms: ClassroomDetailRecord[];
}

export function AdminClassesTable({ classrooms }: AdminClassesTableProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleArchiveToggle(id: string, nextArchived: boolean) {
    setErrorMessage(null);
    startTransition(async () => {
      const res = await toggleClassroomArchiveAction(id, nextArchived);
      if (!res.ok) {
        setErrorMessage(res.error?.message ?? "Failed to update classroom.");
        return;
      }
      router.refresh();
    });
  }

  if (classrooms.length === 0) {
    return (
      <EmptyState
        title="No classrooms found"
        description="Create classrooms and assign teachers, grade levels, and subjects."
        action={
          <Button asChild variant="outline">
            <Link href={ACADEMIC_ROUTES.classCreate}>Create Classroom</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {errorMessage ? (
        <ErrorState title="Action failed" message={errorMessage} />
      ) : null}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Classroom</TableHead>
            <TableHead>Teacher</TableHead>
            <TableHead>Grade / Subject</TableHead>
            <TableHead>Join Code</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-12 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {classrooms.map((cls) => (
            <TableRow key={cls.id}>
              <TableCell className="font-medium">
                <Link
                  href={ACADEMIC_ROUTES.classDetail(cls.id)}
                  className="hover:underline"
                >
                  {cls.name}
                </Link>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {cls.teacher?.full_name ?? "Unassigned"}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {cls.grade_level?.name ?? "—"} · {cls.subject?.name ?? "—"}
              </TableCell>
              <TableCell className="font-mono text-xs">{cls.join_code}</TableCell>
              <TableCell>
                <Badge variant={cls.is_archived ? "outline" : "secondary"}>
                  {cls.is_archived ? "Archived" : "Active"}
                </Badge>
              </TableCell>
              <TableCell className="text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={isPending}
                      aria-label={`Actions for ${cls.name}`}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link href={ACADEMIC_ROUTES.classDetail(cls.id)}>
                        View &amp; manage roster
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href={ACADEMIC_ROUTES.classEdit(cls.id)}>Edit</Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() =>
                        handleArchiveToggle(cls.id, !cls.is_archived)
                      }
                    >
                      {cls.is_archived ? "Restore classroom" : "Archive classroom"}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
