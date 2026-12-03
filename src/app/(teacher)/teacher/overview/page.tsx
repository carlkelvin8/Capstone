import {SchoolFeed} from "@/modules/classroom-management/components/SchoolFeed";
import { requireRole } from "@/modules/authentication/auth";
import { TeacherOverviewPage } from "@/modules/teacher/pages/TeacherOverviewPage";
import { parsePageParam } from "@/shared/utils/paginate";

interface Props {
  searchParams: Promise<{ page?: string | string[] }>;
}

export default async function TeacherOverviewRoute({ searchParams }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { page } = await searchParams;
  return (
    <div className="space-y-6"><SchoolFeed actorId={session.userId} role={session.profile.role}/><TeacherOverviewPage
      teacherId={session.userId}
      actorRole={session.profile.role}
      page={parsePageParam(page)}
    /></div>
  );
}
