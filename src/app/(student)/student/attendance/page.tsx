import { requireRole } from "@/modules/authentication/auth";
import { getStudentAttendance } from "@/modules/attendance/service";
import { StudentAttendanceOverview } from "@/modules/attendance/components/StudentAttendanceOverview";
import { PageHeader } from "@/shared/ui/page-header";

export default async function StudentAttendanceRoute() {
  const session = await requireRole(["student"]);
  const records = await getStudentAttendance(session.userId, session.profile.role);

  return (
    <div className="space-y-6">
      <PageHeader title="My Attendance" description="See your attendance records and status across your classes." />
      <StudentAttendanceOverview records={records} />
    </div>
  );
}
