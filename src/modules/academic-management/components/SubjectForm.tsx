"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { createSubjectAction, updateSubjectAction } from "../actions";
import type { GradeLevelRecord, SubjectRecord } from "../db";
import { ACADEMIC_ROUTES } from "../routes";

interface SubjectFormProps {
  initial?: SubjectRecord;
  gradeLevels: GradeLevelRecord[];
}

export function SubjectForm({ initial, gradeLevels }: SubjectFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isEdit = Boolean(initial);
  const selectedSet = new Set(initial?.grade_level_ids ?? []);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const res = isEdit
        ? await updateSubjectAction(formData)
        : await createSubjectAction(formData);

      if (!res.ok || !res.data) {
        setErrorMessage(res.error?.message ?? "Failed to save subject.");
        return;
      }

      router.push(
        isEdit
          ? ACADEMIC_ROUTES.subjectDetail(res.data.id)
          : ACADEMIC_ROUTES.subjects
      );
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-lg space-y-4">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      {errorMessage ? (
        <ErrorState title="Save failed" message={errorMessage} />
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="code">Subject Code</Label>
        <Input
          id="code"
          name="code"
          defaultValue={initial?.code ?? ""}
          required
          placeholder="HIST-5"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="name">Subject Name</Label>
        <Input
          id="name"
          name="name"
          defaultValue={initial?.name ?? ""}
          required
          placeholder="World History"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="description">Description</Label>
        <Input
          id="description"
          name="description"
          defaultValue={initial?.description ?? ""}
          placeholder="Curriculum overview"
        />
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Associated Grade Levels</legend>
        <div className="grid grid-cols-1 gap-2 rounded-md border p-3 sm:grid-cols-2">
          {gradeLevels.length === 0 ? (
            <p className="col-span-2 text-xs text-muted-foreground">
              No active grade levels configured yet.
            </p>
          ) : (
            gradeLevels.map((grade) => (
              <label
                key={grade.id}
                className="flex items-center gap-2 text-sm cursor-pointer"
              >
                <input
                  type="checkbox"
                  name="gradeLevelIds"
                  value={grade.id}
                  defaultChecked={selectedSet.has(grade.id)}
                  className="h-4 w-4 rounded border-input"
                />
                <span>{grade.name}</span>
              </label>
            ))
          )}
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <Label htmlFor="isActive">Availability</Label>
        <select
          id="isActive"
          name="isActive"
          defaultValue={initial ? (initial.is_active ? "true" : "false") : "true"}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
      </div>

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving..." : isEdit ? "Save changes" : "Create subject"}
        </Button>
        <Button asChild variant="outline">
          <Link href={ACADEMIC_ROUTES.subjects}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
