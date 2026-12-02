import { requireRole } from "@/modules/authentication/auth";
import { TeacherOverviewPage } from "@/modules/teacher/pages/TeacherOverviewPage";

export default async function TeacherOverviewRoute() {
  const session = await requireRole(["teacher", "admin"]);
  return (
    <TeacherOverviewPage
      teacherId={session.userId}
      actorRole={session.profile.role}
    />
  );
}
