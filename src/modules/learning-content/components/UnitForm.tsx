"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { announceSaved } from "@/shared/ui/save-confirmation";
import { useFormDirty } from "@/shared/ui/use-form-dirty";
import { Button } from "@/shared/ui/button";
import { ActionFeedback, UnsavedChangesNotice } from "@/shared/ui/action-feedback";
import { ErrorState } from "@/shared/ui/error-state";
import { useUnsavedChangesGuard } from "@/shared/ui/use-unsaved-changes-guard";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { saveLearningUnitAction } from "../actions";
import type { LearningModuleRecord } from "../db";
import { LEARNING_CONTENT_ROUTES } from "../routes";

interface UnitFormProps {
  initial?: LearningModuleRecord;
  gradeLevels: Array<{ id: string; name: string }>;
  subjects: Array<{ id: string; name: string }>;
  gameWorlds: Array<{ id: string; title: string }>;
}

export function UnitForm({
  initial,
  gradeLevels,
  subjects,
  gameWorlds,
}: UnitFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const dirtyForm = useFormDirty(setIsDirty);
  useUnsavedChangesGuard(isDirty || isPending, isPending ? "Your save is finishing. Leave this page?" : undefined);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      try {
        const res = await saveLearningUnitAction(formData);
        if (!res.ok || !res.data) {
          setErrorMessage(`${res.error?.message ?? "Could not save the unit."} Your edits are still here. Review the form and try again.`);
          return;
        }
        setIsDirty(false);
        setSuccessMessage("Unit saved. Opening the unit…");
        announceSaved("Unit saved successfully.");
        router.push(LEARNING_CONTENT_ROUTES.unitDetail(res.data.id));
        router.refresh();
      } catch {
        setErrorMessage("Could not save the unit because the connection was interrupted. Your edits are still here; check your connection and try again.");
      }
    });
  }

  return (
    <form {...dirtyForm} onSubmit={handleSubmit} className="content-editor-form max-w-xl space-y-4">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      {errorMessage ? (
        <ErrorState title="Save failed" message={errorMessage} />
      ) : null}
      {successMessage ? <ActionFeedback state="success" message={successMessage} /> : null}
      {isDirty && !isPending ? <UnsavedChangesNotice /> : null}
      {isPending && !successMessage ? <ActionFeedback state="pending" message="Saving unit… Keep this page open." /> : null}

      <fieldset disabled={isPending || Boolean(successMessage)} className="min-w-0 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="title">Unit Title</Label>
        <Input
          id="title"
          name="title"
          defaultValue={initial?.title ?? ""}
          required
          placeholder="Fractions and Decimals"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="gradeLevelId">Grade Level</Label>
          <select
            id="gradeLevelId"
            name="gradeLevelId"
            defaultValue={initial?.grade_level_id ?? gradeLevels[0]?.id ?? ""}
            required
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {gradeLevels.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="subjectId">Subject</Label>
          <select
            id="subjectId"
            name="subjectId"
            defaultValue={initial?.subject_id ?? subjects[0]?.id ?? ""}
            required
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="gameMapId">Game World (Optional)</Label>
        <select
          id="gameMapId"
          name="gameMapId"
          defaultValue={initial?.game_map_id ?? ""}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">None selected</option>
          {gameWorlds.map((w) => (
            <option key={w.id} value={w.id}>
              {w.title}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="summary">Description</Label>
        <textarea
          id="summary"
          name="summary"
          rows={3}
          required
          defaultValue={initial?.summary ?? ""}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          placeholder="Describe what students will learn in this unit..."
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="objectivesText">
          Learning Objectives (one per line)
        </Label>
        <textarea
          id="objectivesText"
          name="objectivesText"
          rows={3}
          defaultValue={(initial?.objectives ?? []).join("\n")}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          placeholder="Compare equivalent fractions&#10;Convert fractions to decimals"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="status">Publication State</Label>
        <select
          id="status"
          name="status"
          defaultValue={initial?.status ?? "draft"}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      <div className="content-editor-actions">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save Unit"}
        </Button>
        <Button asChild variant="outline">
          <Link href={LEARNING_CONTENT_ROUTES.units}>Cancel</Link>
        </Button>
      </div>
      </fieldset>
    </form>
  );
}
