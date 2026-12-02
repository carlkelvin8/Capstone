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
import {
  deleteGradeLevelAction,
  toggleGradeLevelStatusAction,
} from "../actions";
import type { GradeLevelRecord } from "../db";
import { ACADEMIC_ROUTES } from "../routes";

interface GradeLevelsTableProps {
  gradeLevels: GradeLevelRecord[];
}

export function GradeLevelsTable({ gradeLevels }: GradeLevelsTableProps) {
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

  if (gradeLevels.length === 0) {
    return (
      <EmptyState
        title="No grade levels found"
        description="Configure supported K–12 grade levels to organize subjects and classrooms."
        action={
          <Button asChild variant="outline">
            <Link href={ACADEMIC_ROUTES.gradeLevelCreate}>Add Grade Level</Link>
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
            <TableHead>Order</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-12 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {gradeLevels.map((grade) => (
            <TableRow key={grade.id}>
              <TableCell className="font-mono text-xs">{grade.code}</TableCell>
              <TableCell className="font-medium">
                <Link
                  href={ACADEMIC_ROUTES.gradeLevelDetail(grade.id)}
                  className="hover:underline"
                >
                  {grade.name}
                </Link>
              </TableCell>
              <TableCell>{grade.sort_order}</TableCell>
              <TableCell>
                <Badge variant={grade.is_active ? "outline" : "destructive"}>
                  {grade.is_active ? "Active" : "Inactive"}
                </Badge>
              </TableCell>
              <TableCell className="text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={isPending}
                      aria-label={`Actions for ${grade.name}`}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link href={ACADEMIC_ROUTES.gradeLevelDetail(grade.id)}>
                        View details
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href={ACADEMIC_ROUTES.gradeLevelEdit(grade.id)}>
                        Edit
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() =>
                        handleAction(() =>
                          toggleGradeLevelStatusAction(grade.id, !grade.is_active)
                        )
                      }
                    >
                      {grade.is_active ? "Deactivate" : "Activate"}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() =>
                        handleAction(() => deleteGradeLevelAction(grade.id))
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
