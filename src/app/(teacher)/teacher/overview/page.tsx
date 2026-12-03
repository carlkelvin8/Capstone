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
    <TeacherOverviewPage
      teacherId={session.userId}
      actorRole={session.profile.role}
      page={parsePageParam(page)}
    />
  );
}
