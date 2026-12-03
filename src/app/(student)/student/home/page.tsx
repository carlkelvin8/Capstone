import {SchoolFeed} from "@/modules/classroom-management/components/SchoolFeed";
import { requireRole } from "@/modules/authentication/auth";
import { StudentHomeView } from "@/modules/student/components/StudentHomeView";
import { getStudentHomeDashboard } from "@/modules/student/service";

export default async function StudentHomeRoute() {
  const session = await requireRole(["student"]);
  const data = await getStudentHomeDashboard(
    session.userId,
    session.profile.role
  );

  return <div className="space-y-6"><SchoolFeed actorId={session.userId} role={session.profile.role}/><StudentHomeView data={data} /></div>;
}
