"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import type { ProfileRow } from "@/shared/supabase/types";
import {
  createAdminClassroomAction,
  updateAdminClassroomAction,
} from "../actions";
import type {
  ClassroomDetailRecord,
  GradeLevelRecord,
  SchoolYearRecord,
  SubjectRecord,
} from "../db";
import { ACADEMIC_ROUTES } from "../routes";

interface AdminClassFormProps {
  initial?: ClassroomDetailRecord;
  teachers: ProfileRow[];
  gradeLevels: GradeLevelRecord[];
  subjects: SubjectRecord[];
  schoolYears: SchoolYearRecord[];
}

export function AdminClassForm({
  initial,
  teachers,
  gradeLevels,
  subjects,
  schoolYears,
}: AdminClassFormProps) {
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
        ? await updateAdminClassroomAction(formData)
        : await createAdminClassroomAction(formData);

      if (!res.ok || !res.data) {
        setErrorMessage(res.error?.message ?? "Failed to save classroom.");
        return;
      }

      router.push(
        isEdit
          ? ACADEMIC_ROUTES.classDetail(res.data.id)
          : ACADEMIC_ROUTES.classes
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
        <Label htmlFor="name">Classroom Name</Label>
        <Input
          id="name"
          name="name"
          defaultValue={initial?.name ?? ""}
          required
          placeholder="Section A - Morning"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="joinCode">Join Code</Label>
        <Input
          id="joinCode"
          name="joinCode"
          defaultValue={initial?.join_code ?? ""}
          required
          minLength={6}
          maxLength={10}
          placeholder="MATH6A"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="teacherId">Assigned Teacher</Label>
        <select
          id="teacherId"
          name="teacherId"
          defaultValue={initial?.teacher_id ?? teachers[0]?.id ?? ""}
          required
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {teachers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.full_name} ({t.email})
            </option>
          ))}
        </select>
      </div>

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
              {g.name} ({g.code})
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
              {s.name} ({s.code})
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="schoolYearId">School Year</Label>
        <select
          id="schoolYearId"
          name="schoolYearId"
          defaultValue={initial?.school_year_id ?? schoolYears[0]?.id ?? ""}
          required
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {schoolYears.map((y) => (
            <option key={y.id} value={y.id}>
              {y.label}
            </option>
          ))}
        </select>
      </div>

      {isEdit ? (
        <div className="space-y-1.5">
          <Label htmlFor="isArchived">Status</Label>
          <select
            id="isArchived"
            name="isArchived"
            defaultValue={initial?.is_archived ? "true" : "false"}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="false">Active</option>
            <option value="true">Archived</option>
          </select>
        </div>
      ) : null}

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={isPending}>
          {isPending
            ? "Saving..."
            : isEdit
              ? "Save changes"
              : "Create classroom"}
        </Button>
        <Button asChild variant="outline">
          <Link href={ACADEMIC_ROUTES.classes}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
