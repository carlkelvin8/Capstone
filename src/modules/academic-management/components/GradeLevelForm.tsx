"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { createGradeLevelAction, updateGradeLevelAction } from "../actions";
import type { GradeLevelRecord } from "../db";
import { ACADEMIC_ROUTES } from "../routes";

interface GradeLevelFormProps {
  initial?: GradeLevelRecord;
}

export function GradeLevelForm({ initial }: GradeLevelFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isEdit = Boolean(initial);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const res = isEdit
        ? await updateGradeLevelAction(formData)
        : await createGradeLevelAction(formData);

      if (!res.ok || !res.data) {
        setErrorMessage(res.error?.message ?? "Failed to save grade level.");
        return;
      }

      router.push(
        isEdit
          ? ACADEMIC_ROUTES.gradeLevelDetail(res.data.id)
          : ACADEMIC_ROUTES.gradeLevels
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
        <Label htmlFor="code">Code</Label>
        <Input
          id="code"
          name="code"
          defaultValue={initial?.code ?? ""}
          required
          placeholder="G7"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="name">Grade Level Name</Label>
        <Input
          id="name"
          name="name"
          defaultValue={initial?.name ?? ""}
          required
          placeholder="Grade 7"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="sortOrder">Sort Order</Label>
        <Input
          id="sortOrder"
          name="sortOrder"
          type="number"
          min={1}
          max={20}
          defaultValue={initial?.sort_order ?? 1}
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="description">Description</Label>
        <Input
          id="description"
          name="description"
          defaultValue={initial?.description ?? ""}
          placeholder="Optional curriculum summary"
        />
      </div>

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
          {isPending
            ? "Saving..."
            : isEdit
              ? "Save changes"
              : "Create grade level"}
        </Button>
        <Button asChild variant="outline">
          <Link href={ACADEMIC_ROUTES.gradeLevels}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
