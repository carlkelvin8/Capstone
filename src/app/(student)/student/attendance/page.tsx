import { redirect } from "next/navigation";
import { requireRole } from "@/modules/authentication/auth";
import { getStudentAttendance } from "@/modules/attendance/service";
import { StudentAttendanceOverview } from "@/modules/attendance/components/StudentAttendanceOverview";
import { PageHeader } from "@/shared/ui/page-header";
import { AppError } from "@/shared/errors/app-error";

export default async function StudentAttendanceRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireRole(["student"]);
  const query = await searchParams;
  const cursor = typeof query.cursor === "string" ? query.cursor : undefined;
  const attendance = await getStudentAttendance(session.userId, session.profile.role, query.cursor).catch((error: unknown) => {
    if (error instanceof AppError && error.code === "VALIDATION_ERROR") redirect("/student/attendance");
    throw error;
  });

  return (
    <div className="space-y-6">
      <PageHeader title="My Attendance" description="See your attendance records and status across your classes." />
      <StudentAttendanceOverview page={attendance} cursor={cursor} />
    </div>
  );
}
