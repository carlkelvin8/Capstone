"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { ErrorState } from "@/shared/ui/error-state";
import type { ProfileRow } from "@/shared/supabase/types";
import { enrollStudentAction } from "../actions";

interface EnrollStudentFormProps {
  classroomId: string;
  availableStudents: ProfileRow[];
}

export function EnrollStudentForm({
  classroomId,
  availableStudents,
}: EnrollStudentFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (availableStudents.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        All active students are already enrolled in this classroom.
      </p>
    );
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const res = await enrollStudentAction(formData);
      if (!res.ok) {
        setErrorMessage(res.error?.message ?? "Failed to enroll student.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <input type="hidden" name="classroomId" value={classroomId} />
      {errorMessage ? (
        <ErrorState title="Enrollment failed" message={errorMessage} />
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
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
      </div>
    </form>
  );
}
