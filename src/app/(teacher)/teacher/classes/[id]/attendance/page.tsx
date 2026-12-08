import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { requireRole } from "@/modules/authentication/auth";
import { AttendanceRegister } from "@/modules/attendance/components/AttendanceRegister";
import { attendanceDateSchema, getSchoolDate } from "@/modules/attendance/schemas";
import { getTeacherAttendance } from "@/modules/attendance/service";
import { ClassroomSubNav } from "@/modules/classroom-management/components/ClassroomSubNav";
import { CLASSROOM_ROUTES } from "@/modules/classroom-management/routes";
import { PageHeader } from "@/shared/ui/page-header";
import { Button } from "@/shared/ui/button";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ date?: string }>;
}

export default async function TeacherClassAttendanceRoute({ params, searchParams }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const today = getSchoolDate();
  const parsedDate = attendanceDateSchema.safeParse(query.date);
  const date = parsedDate.success ? parsedDate.data : today;
  const attendance = await getTeacherAttendance(session.userId, session.profile.role, id, date);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${attendance.classroom.name}: Attendance`}
        description="Record and review the daily attendance register for your class."
      />
      <ClassroomSubNav classroomId={attendance.classroom.id} />
      <form method="get" className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <label htmlFor="attendance-date" className="mb-1.5 block text-sm font-medium">Attendance date</label>
          <input id="attendance-date" name="date" type="date" max={today} defaultValue={attendance.date} required className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-auto" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="outline"><CalendarDays className="mr-2 h-4 w-4" aria-hidden="true" />Load date</Button>
          {attendance.date !== today ? <Button asChild variant="ghost"><Link href={CLASSROOM_ROUTES.attendance(attendance.classroom.id)}>Today</Link></Button> : null}
        </div>
      </form>
      <AttendanceRegister
        key={`${attendance.classroom.id}:${attendance.date}`}
        classroomId={attendance.classroom.id}
        attendanceDate={attendance.date}
        students={attendance.students}
        records={attendance.records}
        corrections={attendance.corrections}
      />
    </div>
  );
}
