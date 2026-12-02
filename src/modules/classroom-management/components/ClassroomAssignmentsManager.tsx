"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MoreHorizontal } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
  assignContentToClassroomAction,
  removeClassroomAssignmentAction,
} from "../actions";
import type { ClassroomAssignmentRecord } from "../db";

interface ClassroomAssignmentsManagerProps {
  classroomId: string;
  assignments: ClassroomAssignmentRecord[];
  options: {
    modules: Array<{ id: string; title: string }>;
    quests: Array<{ id: string; title: string }>;
    assessments: Array<{ id: string; title: string }>;
  };
}

export function ClassroomAssignmentsManager({
  classroomId,
  assignments,
  options,
}: ClassroomAssignmentsManagerProps) {
  const router = useRouter();
  const [targetType, setTargetType] = useState<"module" | "quest" | "assessment">(
    "module"
  );
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const currentItems =
    targetType === "module"
      ? options.modules
      : targetType === "quest"
        ? options.quests
        : options.assessments;

  function handleAssign(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      const res = await assignContentToClassroomAction(formData);
      if (!res.ok) {
        setErrorMessage(res.error?.message ?? "Failed to assign content.");
        return;
      }
      router.refresh();
    });
  }

  function handleRemove(assignmentId: string) {
    setErrorMessage(null);
    startTransition(async () => {
      const res = await removeClassroomAssignmentAction(
        classroomId,
        assignmentId
      );
      if (!res.ok) {
        setErrorMessage(res.error?.message ?? "Failed to remove assignment.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {errorMessage ? (
        <ErrorState title="Assignment error" message={errorMessage} />
      ) : null}

      <form
        onSubmit={handleAssign}
        className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center"
      >
        <input type="hidden" name="classroomId" value={classroomId} />
        <select
          aria-label="Resource type"
          name="targetType"
          value={targetType}
          onChange={(e) =>
            setTargetType(e.target.value as "module" | "quest" | "assessment")
          }
          className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="module">Published Learning Unit</option>
          <option value="quest">Published Quest</option>
          <option value="assessment">Assessment</option>
        </select>

        <select
          aria-label="Select resource to assign"
          name="targetId"
          defaultValue={currentItems[0]?.id ?? ""}
          disabled={currentItems.length === 0}
          className="flex h-9 flex-1 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          {currentItems.length === 0 ? (
            <option value="">No published items available</option>
          ) : (
            currentItems.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))
          )}
        </select>

        <Button
          type="submit"
          size="sm"
          disabled={isPending || currentItems.length === 0}
        >
          {isPending ? "Assigning..." : "Assign to class"}
        </Button>
      </form>

      {assignments.length === 0 ? (
        <EmptyState
          title="No learning assignments yet"
          description="Assign published learning modules, quests, or assessments to this classroom above."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Type</TableHead>
              <TableHead>Title</TableHead>
              <TableHead>Assigned</TableHead>
              <TableHead className="w-12 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {assignments.map((item) => {
              const typeLabel = item.module_id
                ? "Learning Unit"
                : item.quest_id
                  ? "Quest"
                  : "Assessment";
              const title =
                item.learning_module?.title ??
                item.quest?.title ??
                item.assessment?.title ??
                "—";

              return (
                <TableRow key={item.id}>
                  <TableCell>
                    <Badge variant="outline">{typeLabel}</Badge>
                  </TableCell>
                  <TableCell className="font-medium">{title}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(item.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={isPending}
                          aria-label={`Actions for ${title}`}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() => handleRemove(item.id)}
                          className="text-destructive"
                        >
                          Remove assignment
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
