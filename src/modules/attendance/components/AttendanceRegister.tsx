"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { Check, LoaderCircle, Users } from "lucide-react";
import { saveAttendanceAction } from "../actions";
import type { SaveAttendanceResult } from "../actions";
import type { AttendanceRecord, AttendanceStudent } from "../db";
import type { AttendanceStatus } from "../schemas";
import type { ActionResult } from "@/shared/errors/app-error";
import { Button } from "@/shared/ui/button";

interface AttendanceRegisterProps {
  classroomId: string;
  attendanceDate: string;
  students: AttendanceStudent[];
  records: AttendanceRecord[];
}

type Draft = { status: AttendanceStatus | ""; note: string };

const STATUSES: Array<{ value: AttendanceStatus; label: string }> = [
  { value: "present", label: "Present" },
  { value: "late", label: "Late" },
  { value: "absent", label: "Absent" },
  { value: "excused", label: "Excused" },
];

function initialDrafts(records: AttendanceRecord[]): Record<string, Draft> {
  return Object.fromEntries(records.map((record) => [record.student_id, {
    status: record.status,
    note: record.note ?? "",
  }]));
}

export function AttendanceRegister({
  classroomId,
  attendanceDate,
  students,
  records,
}: AttendanceRegisterProps) {
  const [drafts, setDrafts] = useState(() => initialDrafts(records));
  const [actionState, formAction, isPending] = useActionState<
    ActionResult<SaveAttendanceResult> | null,
    FormData
  >(saveAttendanceAction, null);
  const [notice, setNotice] = useState<ActionResult<SaveAttendanceResult> | null>(null);
  const [savedStudentIds, setSavedStudentIds] = useState(() => new Set(records.map((record) => record.student_id)));

  useEffect(() => {
    if (!actionState) return;
    setNotice(actionState);
    if (actionState.ok && actionState.data) {
      setDrafts(Object.fromEntries(actionState.data.entries.map((entry) => [entry.studentId, {
        status: entry.status as AttendanceStatus,
        note: entry.note,
      }])));
      setSavedStudentIds(new Set(actionState.data.entries.map((entry) => entry.studentId)));
    }
  }, [actionState]);

  const markedCount = useMemo(
    () => students.filter((student) => Boolean(drafts[student.id]?.status)).length,
    [drafts, students]
  );
  const entries = students
    .filter((student) => drafts[student.id]?.status)
    .map((student) => ({
      studentId: student.id,
      status: drafts[student.id]!.status,
      note: drafts[student.id]!.note,
    }));

  function updateStudent(studentId: string, values: Partial<Draft>) {
    setNotice(null);
    setDrafts((current) => ({
      ...current,
      [studentId]: { status: "", note: "", ...current[studentId], ...values },
    }));
  }

  function markAllPresent() {
    setNotice(null);
    setDrafts(Object.fromEntries(students.map((student) => [student.id, {
      status: "present" as const,
      note: drafts[student.id]?.note ?? "",
    }])));
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="classroomId" value={classroomId} />
      <input type="hidden" name="attendanceDate" value={attendanceDate} />
      <input type="hidden" name="entries" value={JSON.stringify(entries)} />

      <section aria-label="Attendance summary" className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Enrolled students</p>
          <p className="mt-1 text-2xl font-semibold">{students.length}</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Marked for this date</p>
          <p className="mt-1 text-2xl font-semibold">{markedCount}<span className="text-base font-normal text-muted-foreground"> / {students.length}</span></p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border bg-card p-4 text-sm text-muted-foreground">
          <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
          Records are private to this class and the student.
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border bg-card" aria-label="Student attendance">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
          <div>
            <h2 className="font-semibold">Daily register</h2>
            <p className="text-sm text-muted-foreground">Choose a status for each student. Unmarked students are not saved.</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={markAllPresent} disabled={students.length === 0 || isPending}>
            <Check className="mr-2 h-4 w-4" aria-hidden="true" /> Mark all present
          </Button>
        </div>

        {students.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">There are no students enrolled in this class yet.</div>
        ) : (
          <ul className="divide-y">
            {students.map((student) => {
              const draft = drafts[student.id] ?? { status: "", note: "" };
              return (
                <li key={student.id} className="grid min-w-0 gap-3 p-4 md:grid-cols-[minmax(0,1fr)_11rem_minmax(12rem,0.8fr)] md:items-center">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{student.full_name}</p>
                    <p className="truncate text-xs text-muted-foreground">{student.email}</p>
                  </div>
                  <div className="min-w-0">
                    <label htmlFor={`attendance-${student.id}`} className="mb-1 block text-xs font-medium text-muted-foreground">Attendance status</label>
                    <select
                      id={`attendance-${student.id}`}
                      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      value={draft.status}
                      onChange={(event) => updateStudent(student.id, { status: event.target.value as AttendanceStatus | "" })}
                    >
                      {!savedStudentIds.has(student.id) ? <option value="">Choose status</option> : null}
                      {STATUSES.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label htmlFor={`note-${student.id}`} className="mb-1 block text-xs font-medium text-muted-foreground">Teacher note <span className="font-normal">(visible to student)</span></label>
                    <input
                      id={`note-${student.id}`}
                      type="text"
                      maxLength={300}
                      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      value={draft.note}
                      onChange={(event) => updateStudent(student.id, { note: event.target.value })}
                      placeholder="Add a short note"
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex flex-col-reverse gap-3 border-t p-4 sm:flex-row sm:items-center sm:justify-between">
          <p role="status" aria-live="polite" className="min-h-5 text-sm">
            {notice?.ok
              ? notice.data?.auditWarning
                ? `${notice.data.savedCount} records saved. Activity logging is temporarily unavailable; notify your administrator.`
                : `${notice.data?.savedCount ?? 0} attendance records saved.`
              : notice?.error?.message ?? ""}
          </p>
          <Button type="submit" disabled={isPending || students.length === 0 || markedCount === 0}>
            {isPending ? <><LoaderCircle className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />Saving attendance…</> : "Save attendance"}
          </Button>
        </div>
      </section>
    </form>
  );
}
