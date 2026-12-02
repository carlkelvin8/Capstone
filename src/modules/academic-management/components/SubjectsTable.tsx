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
import { deleteSubjectAction, toggleSubjectStatusAction } from "../actions";
import type { SubjectRecord } from "../db";
import { ACADEMIC_ROUTES } from "../routes";

interface SubjectsTableProps {
  subjects: SubjectRecord[];
}

export function SubjectsTable({ subjects }: SubjectsTableProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleAction(fn: () => Promise<{ ok: boolean; error?: { message: string } }>) {
    setErrorMessage(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        setErrorMessage(res.error?.message ?? "Operation failed.");
        return;
      }
      router.refresh();
    });
  }

  if (subjects.length === 0) {
    return (
      <EmptyState
        title="No subjects found"
        description="Create configurable curriculum subjects and associate them with grade levels."
        action={
          <Button asChild variant="outline">
            <Link href={ACADEMIC_ROUTES.subjectCreate}>Add Subject</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {errorMessage ? (
        <ErrorState title="Action blocked" message={errorMessage} />
      ) : null}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Code</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Grade Levels</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-12 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {subjects.map((subject) => (
            <TableRow key={subject.id}>
              <TableCell className="font-mono text-xs">{subject.code}</TableCell>
              <TableCell className="font-medium">
                <Link
                  href={ACADEMIC_ROUTES.subjectDetail(subject.id)}
                  className="hover:underline"
                >
                  {subject.name}
                </Link>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {subject.grade_level_ids?.length ?? 0} linked
              </TableCell>
              <TableCell>
                <Badge variant={subject.is_active ? "outline" : "destructive"}>
                  {subject.is_active ? "Active" : "Inactive"}
                </Badge>
              </TableCell>
              <TableCell className="text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={isPending}
                      aria-label={`Actions for ${subject.name}`}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link href={ACADEMIC_ROUTES.subjectDetail(subject.id)}>
                        View details
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href={ACADEMIC_ROUTES.subjectEdit(subject.id)}>
                        Edit
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() =>
                        handleAction(() =>
                          toggleSubjectStatusAction(subject.id, !subject.is_active)
                        )
                      }
                    >
                      {subject.is_active ? "Deactivate" : "Activate"}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() =>
                        handleAction(() => deleteSubjectAction(subject.id))
                      }
                      className="text-destructive"
                    >
                      Delete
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
