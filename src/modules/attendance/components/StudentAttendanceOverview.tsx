import { CalendarCheck2, CalendarDays, CircleHelp, Clock3, XCircle } from "lucide-react";
import type { StudentAttendanceRecord } from "../db";
import type { AttendancePage } from "../db";
import Link from "next/link";
import { Button } from "@/shared/ui/button";

interface StudentAttendanceOverviewProps {
  page: AttendancePage<StudentAttendanceRecord>;
  cursor?: string;
}

const STATUS_STYLE = {
  present: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  late: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  absent: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  excused: "border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-300",
} as const;

function displayDate(value: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeZone: "Asia/Manila",
  }).format(new Date(`${value}T12:00:00+08:00`));
}

export function StudentAttendanceOverview({ page, cursor }: StudentAttendanceOverviewProps) {
  const { rows: records, summary } = page;
  const counts = {
    present: summary.presentCount,
    late: summary.lateCount,
    absent: summary.absentCount,
    excused: summary.excusedCount,
  };
  const countedDays = counts.present + counts.late + counts.absent;
  const attendanceRate = countedDays > 0
    ? Math.round(((counts.present + counts.late) / countedDays) * 100)
    : null;

  return (
    <div className="space-y-6">
      <section aria-label="Attendance summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard label="Attendance rate" value={attendanceRate === null ? "—" : `${attendanceRate}%`} detail="Of recorded, non-excused class sessions" icon={<CalendarCheck2 className="h-4 w-4" aria-hidden="true" />} />
        <SummaryCard label="Present" value={String(counts.present)} detail="Class sessions marked present" icon={<CalendarDays className="h-4 w-4" aria-hidden="true" />} />
        <SummaryCard label="Late" value={String(counts.late)} detail="Class sessions marked late" icon={<Clock3 className="h-4 w-4" aria-hidden="true" />} />
        <SummaryCard label="Absent" value={String(counts.absent)} detail={`${counts.excused} excused ${counts.excused === 1 ? "session" : "sessions"} excluded from rate`} icon={<XCircle className="h-4 w-4" aria-hidden="true" />} />
        </section>

      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="border-b p-4 sm:p-5">
          <h2 className="font-semibold">Attendance history</h2>
          <p className="mt-1 text-sm text-muted-foreground">Records your teachers have submitted for your classes.</p>
        </div>
        {records.length === 0 && cursor ? (
          <div className="flex flex-col items-center px-5 py-12 text-center">
            <p className="font-medium">No more attendance records</p>
            <Button asChild variant="outline" size="sm" className="mt-3"><Link href="/student/attendance">Return to first page</Link></Button>
          </div>
        ) : records.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-12 text-center">
            <span className="mb-3 grid h-11 w-11 place-items-center rounded-full bg-muted text-muted-foreground"><CircleHelp className="h-5 w-5" aria-hidden="true" /></span>
            <p className="font-medium">No attendance records yet</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">When a teacher records attendance for your class, your daily status will appear here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[38rem] text-left text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr><th scope="col" className="px-4 py-3 font-medium sm:px-5">Date</th><th scope="col" className="px-4 py-3 font-medium sm:px-5">Class</th><th scope="col" className="px-4 py-3 font-medium sm:px-5">Status</th><th scope="col" className="px-4 py-3 font-medium sm:px-5">Teacher note</th></tr>
              </thead>
              <tbody className="divide-y">
                {records.map((record) => (
                  <tr key={record.id}>
                    <td className="whitespace-nowrap px-4 py-3.5 font-medium sm:px-5">{displayDate(record.attendance_date)}</td>
                    <td className="px-4 py-3.5 sm:px-5"><span className="block font-medium">{record.classroom_name}</span><span className="text-xs text-muted-foreground">{record.subject_name}</span></td>
                    <td className="px-4 py-3.5 sm:px-5"><span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium capitalize ${STATUS_STYLE[record.status]}`}>{record.status}</span></td>
                    <td className="max-w-xs px-4 py-3.5 text-muted-foreground sm:px-5">{record.note || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="border-t px-4 py-3 text-xs text-muted-foreground sm:px-5">Each record represents one class session. Attendance rate excludes excused sessions and includes only records your teachers have submitted.</p>
        {cursor || page.nextCursor ? (
          <nav aria-label="Attendance history pages" className="flex items-center justify-between gap-3 border-t p-4">
            {cursor ? <Button asChild variant="outline" size="sm"><Link href="/student/attendance">First page</Link></Button> : <span />}
            <p className="text-sm text-muted-foreground">Showing {records.length} of {summary.recordCount.toLocaleString()} records</p>
            {page.nextCursor ? <Button asChild variant="outline" size="sm"><Link href={`/student/attendance?cursor=${encodeURIComponent(page.nextCursor)}`}>Next</Link></Button> : <span />}
          </nav>
        ) : null}
      </section>
    </div>
  );
}

function SummaryCard({ label, value, detail, icon }: { label: string; value: string; detail: string; icon: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border bg-card p-4">
      <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground"><span>{label}</span><span aria-hidden="true" className="text-primary">{icon}</span></div>
      <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </div>
  );
}
