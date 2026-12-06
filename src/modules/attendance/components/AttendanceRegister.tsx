"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, History, LoaderCircle, Users } from "lucide-react";
import { saveAttendanceAction } from "../actions";
import type { SaveAttendanceResult } from "../actions";
import type { AttendanceCorrection, AttendanceRecord, AttendanceStudent } from "../db";
import type { AttendanceStatus } from "../schemas";
import type { ActionResult } from "@/shared/errors/app-error";
import { Button } from "@/shared/ui/button";

interface AttendanceRegisterProps {
  classroomId: string;
  attendanceDate: string;
  students: AttendanceStudent[];
  records: AttendanceRecord[];
  corrections: AttendanceCorrection[];
}

type Draft = { status: AttendanceStatus | ""; note: string; correctionReason: string };
type SavedMark = { status: AttendanceStatus; note: string };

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
    correctionReason: "",
  }]));
}

function initialSavedMarks(records: AttendanceRecord[]): Record<string, SavedMark> {
  return Object.fromEntries(records.map((record) => [record.student_id, {
    status: record.status,
    note: record.note ?? "",
  }]));
}

const STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: "Present", late: "Late", absent: "Absent", excused: "Excused",
};

function formatCorrectionTime(value: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila",
  }).format(new Date(value));
}

export function AttendanceRegister({
  classroomId,
  attendanceDate,
  students,
  records,
  corrections,
}: AttendanceRegisterProps) {
  const router = useRouter();
  const [drafts, setDrafts] = useState(() => initialDrafts(records));
  const [actionState, formAction, isPending] = useActionState<
    ActionResult<SaveAttendanceResult> | null,
    FormData
  >(saveAttendanceAction, null);
  const [notice, setNotice] = useState<ActionResult<SaveAttendanceResult> | null>(null);
  const [savedMarks, setSavedMarks] = useState(() => initialSavedMarks(records));

  const correctionsByStudent = useMemo(() => {
    const byStudent = new Map<string, AttendanceCorrection[]>();
    for (const correction of corrections) {
      const entries = byStudent.get(correction.student_id) ?? [];
      entries.push(correction);
      byStudent.set(correction.student_id, entries);
    }
    return byStudent;
  }, [corrections]);

  useEffect(() => {
    if (!actionState) return;
    setNotice(actionState);
    if (actionState.ok && actionState.data) {
      setDrafts(Object.fromEntries(actionState.data.entries.map((entry) => [entry.studentId, {
        status: entry.status as AttendanceStatus,
        note: entry.note,
        correctionReason: "",
      }])));
      setSavedMarks(Object.fromEntries(actionState.data.entries.map((entry) => [entry.studentId, {
        status: entry.status as AttendanceStatus,
        note: entry.note,
      }])));
      router.refresh();
    }
  }, [actionState, router]);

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
    correctionReason: drafts[student.id]!.correctionReason,
    }));

  function updateStudent(studentId: string, values: Partial<Draft>) {
    setNotice(null);
    setDrafts((current) => ({
      ...current,
      [studentId]: {
        status: "", note: "", correctionReason: "", ...current[studentId], ...values,
        ...(Object.prototype.hasOwnProperty.call(values, "status") || Object.prototype.hasOwnProperty.call(values, "note") ? { correctionReason: "" } : {}),
      },
    }));
  }

  function markAllPresent() {
    setNotice(null);
    setDrafts(Object.fromEntries(students.map((student) => [student.id, {
      status: "present" as const,
      note: drafts[student.id]?.note ?? "",
      correctionReason: "",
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
              const draft = drafts[student.id] ?? { status: "", note: "", correctionReason: "" };
              const saved = savedMarks[student.id];
              const needsCorrection = Boolean(saved && (saved.status !== draft.status || saved.note !== draft.note));
              const studentCorrections = correctionsByStudent.get(student.id) ?? [];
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
                      {!saved ? <option value="">Choose status</option> : null}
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
                  {needsCorrection ? (
                    <div className="min-w-0 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 md:col-span-3">
                      <label htmlFor={`correction-${student.id}`} className="mb-1 block text-sm font-medium">
                        Why is this mark being corrected? <span aria-hidden="true" className="text-destructive">*</span>
                      </label>
                      <p id={`correction-help-${student.id}`} className="mb-2 text-xs text-muted-foreground">
                        Explain the change in at least 5 characters. This reason is saved in the permanent class audit history.
                      </p>
                      <textarea
                        id={`correction-${student.id}`}
                        value={draft.correctionReason}
                        onChange={(event) => updateStudent(student.id, { correctionReason: event.target.value })}
                        maxLength={300}
                        minLength={5}
                        required
                        aria-describedby={`correction-help-${student.id}`}
                        className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        placeholder="For example: The student was present; the original mark was entered by mistake."
                      />
                    </div>
                  ) : null}
                  {studentCorrections.length > 0 ? (
                    <details className="min-w-0 rounded-lg border p-3 md:col-span-3">
                      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <History className="h-4 w-4 shrink-0" aria-hidden="true" />
                        Correction history ({studentCorrections.length})
                      </summary>
                      <ol className="mt-3 space-y-3 border-l pl-4">
                        {studentCorrections.map((correction) => (
                          <li key={correction.id} className="space-y-1 text-sm">
                            <p className="font-medium">
                              {STATUS_LABELS[correction.from_status]} <span aria-hidden="true">→</span> {STATUS_LABELS[correction.to_status]}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Changed by {correction.changed_by_name} · <time dateTime={correction.changed_at}>{formatCorrectionTime(correction.changed_at)}</time>
                            </p>
                            <p><span className="font-medium">Reason:</span> {correction.correction_reason}</p>
                            {correction.from_note !== correction.to_note ? (
                              <p className="break-words text-xs text-muted-foreground">
                                Note changed: “{correction.from_note || "(empty)"}” → “{correction.to_note || "(empty)"}”
                              </p>
                            ) : null}
                          </li>
                        ))}
                      </ol>
                    </details>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex flex-col-reverse gap-3 border-t p-4 sm:flex-row sm:items-center sm:justify-between">
          <p role="status" aria-live="polite" className="min-h-5 text-sm">
            {notice?.ok
              ? notice.data?.auditWarning
                ? `${notice.data.savedCount} records saved, ${notice.data.correctedCount} corrected. Activity logging is temporarily unavailable; notify your administrator.`
                : `${notice.data?.savedCount ?? 0} attendance records saved; ${notice.data?.correctedCount ?? 0} correction${notice.data?.correctedCount === 1 ? "" : "s"} recorded in history.`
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
