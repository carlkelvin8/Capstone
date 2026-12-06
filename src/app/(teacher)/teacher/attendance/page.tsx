import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { requireRole } from "@/modules/authentication/auth";
import { AppError } from "@/shared/errors/app-error";
import { listTeacherAttendanceClassrooms } from "@/modules/attendance/db";
import { attendanceReportFilterSchema, getDefaultAttendanceReportRange, getSchoolDate } from "@/modules/attendance/schemas";
import { getTeacherAttendanceReport } from "@/modules/attendance/service";
import { AttendanceExportButton } from "@/modules/attendance/components/AttendanceExportButton";
import { Button } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function singleParam(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function statusLabel(status: string): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function localTime(value: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila",
  }).format(new Date(value));
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function TeacherAttendanceReportPage({ searchParams }: Props) {
  const session = await requireRole(["teacher"]);
  const query = await searchParams;
  const defaults = getDefaultAttendanceReportRange();
  const rawFilters = {
    classroomId: singleParam(query.classroomId) ?? "",
    fromDate: singleParam(query.fromDate) ?? defaults.fromDate,
    toDate: singleParam(query.toDate) ?? defaults.toDate,
  };
  const parsedFilters = attendanceReportFilterSchema.safeParse(rawFilters);
  const repeatedFilter = [query.classroomId, query.fromDate, query.toDate, query.cursor].some(Array.isArray);
  let report: Awaited<ReturnType<typeof getTeacherAttendanceReport>> | null = null;
  let reportError: string | null = null;
  if (parsedFilters.success && !repeatedFilter) {
    try {
      report = await getTeacherAttendanceReport(
        session.userId,
        session.profile.role,
        parsedFilters.data,
        singleParam(query.cursor),
      );
    } catch (error) {
      if (error instanceof AppError && ["VALIDATION_ERROR", "RATE_LIMITED", "FORBIDDEN"].includes(error.code)) {
        reportError = error.message;
      } else {
        throw error;
      }
    }
  }
  const classrooms = report?.classrooms ?? await listTeacherAttendanceClassrooms(session.userId);
  const errors = repeatedFilter
    ? ["Each filter can only be provided once."]
    : parsedFilters.success ? [] : parsedFilters.error.issues.map((issue) => issue.message);
  if (reportError) errors.push(reportError);
  const filters = report?.filters ?? {
    classroomId: rawFilters.classroomId || undefined,
    fromDate: rawFilters.fromDate,
    toDate: rawFilters.toDate,
  };
  const rows = report?.rows ?? [];
  const visibleRows = rows;
  const summary = report?.summary ?? { recordCount: 0, presentCount: 0, lateCount: 0, absentCount: 0, excusedCount: 0 };
  const presentCount = summary.presentCount;
  const lateCount = summary.lateCount;
  const absentCount = summary.absentCount;
  const excusedCount = summary.excusedCount;
  const countedMarks = presentCount + lateCount + absentCount;
  const attendanceRate = countedMarks > 0 ? Math.round(((presentCount + lateCount) / countedMarks) * 100) : null;
  const exportParams = new URLSearchParams({ fromDate: filters.fromDate, toDate: filters.toDate });
  if (filters.classroomId) exportParams.set("classroomId", filters.classroomId);
  const exportFilters = { classroomId: filters.classroomId, fromDate: filters.fromDate, toDate: filters.toDate };
  const firstPageHref = `/teacher/attendance?${exportParams.toString()}`;
  const exportStorageKey = `attendance-export:${session.userId}:${exportParams.toString()}`;
  const nextPageHref = report?.nextCursor
    ? `/teacher/attendance?${new URLSearchParams({ ...Object.fromEntries(exportParams), cursor: report.nextCursor }).toString()}`
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance reports"
        description="Review attendance by class and date range, then export the filtered records as CSV."
      />

      <form method="get" className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2 xl:grid-cols-[minmax(12rem,1.2fr)_minmax(10rem,1fr)_minmax(10rem,1fr)_auto] xl:items-end">
        <div className="min-w-0">
          <label htmlFor="classroomId" className="mb-1.5 block text-sm font-medium">Class</label>
          <select id="classroomId" name="classroomId" defaultValue={filters.classroomId ?? ""} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <option value="">All my classes</option>
            {classrooms.map((classroom) => <option key={classroom.id} value={classroom.id}>{classroom.name}</option>)}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="fromDate" className="mb-1.5 block text-sm font-medium">From date</label>
          <input id="fromDate" name="fromDate" type="date" max={getSchoolDate()} required defaultValue={filters.fromDate} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </div>
        <div className="min-w-0">
          <label htmlFor="toDate" className="mb-1.5 block text-sm font-medium">To date</label>
          <input id="toDate" name="toDate" type="date" max={getSchoolDate()} required defaultValue={filters.toDate} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </div>
        <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-1">
          <Button type="submit" className="flex-1 sm:flex-none"><CalendarDays className="mr-2 h-4 w-4" aria-hidden="true" />Apply filters</Button>
          <AttendanceExportButton key={exportStorageKey} storageKey={exportStorageKey} filters={exportFilters} />
        </div>
      </form>

      {errors.length > 0 ? (
        <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          <p className="font-medium">Check the report filters:</p>
          <ul className="mt-1 list-inside list-disc">{errors.map((error, index) => <li key={`${error}-${index}`}>{error}</li>)}</ul>
        </div>
      ) : null}

      {errors.length === 0 ? (
        <>
          <section aria-label="Attendance report summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {[
              ["Records", summary.recordCount], ["Present", presentCount], ["Late", lateCount],
              ["Absent", absentCount], ["Attendance rate", attendanceRate === null ? "—" : `${attendanceRate}%`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border bg-card p-4">
                <p className="text-xs font-medium text-muted-foreground">{label}</p>
                <p className="mt-1 text-2xl font-semibold">{value}</p>
              </div>
            ))}
          </section>
          <p className="text-xs text-muted-foreground">Attendance rate counts present and late marks; excused records are excluded. {excusedCount} excused record{excusedCount === 1 ? "" : "s"} in this report.</p>
        </>
      ) : null}

      {errors.length > 0 ? null : classrooms.length === 0 ? (
        <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">You do not have any classes to report yet.</div>
      ) : summary.recordCount === 0 ? (
        <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">No attendance records match these filters. Try another class or date range.</div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
          <p>No more records follow this page cursor.</p>
          <Button asChild variant="outline" size="sm" className="mt-3"><Link href={firstPageHref}>Return to first page</Link></Button>
        </div>
      ) : (
        <section aria-label="Attendance report records" className="space-y-3">
          <h2 className="text-lg font-semibold">{summary.recordCount.toLocaleString()} record{summary.recordCount === 1 ? "" : "s"}</h2>

          <p role="status" className="text-sm text-muted-foreground">Showing {visibleRows.length} records from {summary.recordCount.toLocaleString()} matching records.</p>

          <ul className="space-y-3 sm:hidden">
            {visibleRows.map((row) => (
              <li key={row.id} className="space-y-2 rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="truncate font-semibold">{row.student_name}</p><p className="truncate text-sm text-muted-foreground">{row.classroom_name} · {row.subject_name}</p></div>
                  <span className="shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium">{statusLabel(row.status)}</span>
                </div>
                <p className="text-sm text-muted-foreground">{row.attendance_date}</p>
                {row.note ? <p className="break-words text-sm">{row.note}</p> : null}
                <p className="text-xs text-muted-foreground">Marked by {row.marked_by_name}</p>
                {row.last_correction ? (
                  <details className="rounded-md border p-3 text-sm">
                    <summary className="cursor-pointer font-medium">{row.correction_count} correction{row.correction_count === 1 ? "" : "s"} · {row.last_correction.changed_by_name}</summary>
                    <p className="mt-2 text-xs text-muted-foreground">{statusLabel(row.last_correction.from_status)} → {statusLabel(row.last_correction.to_status)} · {localTime(row.last_correction.changed_at)}</p>
                    <p className="mt-1"><span className="font-medium">Reason:</span> {row.last_correction.correction_reason}</p>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto rounded-xl border sm:block">
            <table className="min-w-[900px] w-full text-left text-sm">
              <caption className="sr-only">Attendance records for the selected class and date range</caption>
              <thead className="bg-muted/50"><tr>{["Date", "Class", "Student", "Status", "Note", "Marked by", "Corrections"].map((heading) => <th key={heading} scope="col" className="whitespace-nowrap border-b p-3 font-medium">{heading}</th>)}</tr></thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap border-b p-3">{row.attendance_date}</td>
                    <td className="max-w-48 border-b p-3"><p className="truncate font-medium">{row.classroom_name}</p><p className="truncate text-xs text-muted-foreground">{row.subject_name}</p></td>
                    <th scope="row" className="max-w-52 truncate border-b p-3 font-medium">{row.student_name}</th>
                    <td className="whitespace-nowrap border-b p-3">{statusLabel(row.status)}</td>
                    <td className="max-w-64 break-words border-b p-3">{row.note || "—"}</td>
                    <td className="max-w-40 truncate border-b p-3">{row.marked_by_name}</td>
                    <td className="border-b p-3">
                      {row.last_correction ? <details className="max-w-72"><summary className="cursor-pointer whitespace-nowrap">{row.correction_count} · {row.last_correction.changed_by_name}</summary><p className="mt-2 text-xs text-muted-foreground">{statusLabel(row.last_correction.from_status)} → {statusLabel(row.last_correction.to_status)} · {localTime(row.last_correction.changed_at)}</p><p className="mt-1 break-words text-xs">{row.last_correction.correction_reason}</p></details> : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {singleParam(query.cursor) || report?.nextCursor ? (
            <nav aria-label="Attendance report pages" className="flex items-center justify-between gap-3">
              {singleParam(query.cursor) ? <Button asChild variant="outline" size="sm"><Link href={firstPageHref}>First page</Link></Button> : <span />}
              <p className="text-sm text-muted-foreground">Cursor-based results</p>
              {nextPageHref ? <Button asChild variant="outline" size="sm"><Link href={nextPageHref}>Next</Link></Button> : <span />}
            </nav>
          ) : null}
        </section>
      )}
    </div>
  );
}
