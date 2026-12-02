"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import type { ProfileRow } from "@/shared/supabase/types";
import {
  teacherEnrollStudentAction,
  teacherRemoveStudentAction,
} from "../actions";
import { CLASSROOM_ROUTES } from "../routes";

interface ClassroomRosterManagerProps {
  classroomId: string;
  canManageEnrollment: boolean;
  students: ProfileRow[];
  availableStudents: ProfileRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  initialQuery: string;
}

export function ClassroomRosterManager({
  classroomId,
  canManageEnrollment,
  students,
  availableStudents,
  totalCount,
  page,
  pageSize,
  initialQuery,
}: ClassroomRosterManagerProps) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  function handleSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    params.set("page", "1");
    router.push(`${CLASSROOM_ROUTES.students(classroomId)}?${params.toString()}`);
  }

  function handleEnroll(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await teacherEnrollStudentAction(formData);
      if (!res.ok) {
        setErrorMessage(res.error?.message ?? "Failed to enroll student.");
        return;
      }
      router.refresh();
    });
  }

  function handleRemove(studentId: string) {
    setErrorMessage(null);
    startTransition(async () => {
      const res = await teacherRemoveStudentAction(classroomId, studentId);
      if (!res.ok) {
        setErrorMessage(res.error?.message ?? "Failed to remove student.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {errorMessage ? (
        <ErrorState title="Enrollment action failed" message={errorMessage} />
      ) : null}

      {canManageEnrollment ? (
        availableStudents.length > 0 ? (
          <form
            onSubmit={handleEnroll}
            className="flex flex-col gap-2 rounded-lg border p-4 sm:flex-row sm:items-center"
          >
            <input type="hidden" name="classroomId" value={classroomId} />
            <select
              aria-label="Select student to enroll"
              name="studentId"
              defaultValue={availableStudents[0]?.id ?? ""}
              className="flex h-9 flex-1 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {availableStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} ({s.email})
                </option>
              ))}
            </select>
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending ? "Enrolling..." : "Enroll student"}
            </Button>
          </form>
        ) : null
      ) : (
        <p className="rounded-md border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
          Roster enrollment for this classroom is managed by an administrator.
        </p>
      )}

      <form onSubmit={handleSearch} className="flex gap-2 sm:max-w-sm">
        <Input
          aria-label="Search enrolled students"
          placeholder="Search enrolled students..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Button type="submit" variant="outline" size="sm">
          Search
        </Button>
      </form>

      {students.length === 0 ? (
        <EmptyState
          title="No enrolled students"
          description="Students enrolled in this classroom will appear here."
        />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student Name</TableHead>
                <TableHead>Email</TableHead>
                {canManageEnrollment ? (
                  <TableHead className="w-12 text-right">Actions</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {students.map((student) => (
                <TableRow key={student.id}>
                  <TableCell className="font-medium">
                    {student.full_name}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {student.email}
                  </TableCell>
                  {canManageEnrollment ? (
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={isPending}
                            aria-label={`Actions for ${student.full_name}`}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => handleRemove(student.id)}
                            className="text-destructive"
                          >
                            Remove from classroom
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Showing {students.length} of {totalCount} students (Page {page} of{" "}
              {totalPages})
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                asChild={page > 1}
              >
                {page > 1 ? (
                  <Link
                    href={`${CLASSROOM_ROUTES.students(classroomId)}?page=${page - 1}`}
                  >
                    Previous
                  </Link>
                ) : (
                  <span>Previous</span>
                )}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                asChild={page < totalPages}
              >
                {page < totalPages ? (
                  <Link
                    href={`${CLASSROOM_ROUTES.students(classroomId)}?page=${page + 1}`}
                  >
                    Next
                  </Link>
                ) : (
                  <span>Next</span>
                )}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
