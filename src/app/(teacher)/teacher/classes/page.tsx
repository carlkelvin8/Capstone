import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { TeacherClassesFilterBar } from "@/modules/classroom-management/components/TeacherClassesFilterBar";
import { TeacherClassesTable } from "@/modules/classroom-management/components/TeacherClassesTable";
import { teacherClassFilterSchema } from "@/modules/classroom-management/schemas";
import { getTeacherClassroomsPaginated } from "@/modules/classroom-management/service";

interface Props {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}

export default async function TeacherClassesRoute({ searchParams }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const raw = await searchParams;
  const filters = teacherClassFilterSchema.parse({
    q: raw.q,
    status: raw.status,
    page: raw.page,
  });

  const result = await getTeacherClassroomsPaginated(
    session.userId,
    session.profile.role,
    filters
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Classes"
        description="View classrooms assigned to you, manage students, and assign learning content."
      />
      <TeacherClassesFilterBar
        initialQuery={filters.q}
        initialStatus={filters.status}
      />
      <TeacherClassesTable
        classrooms={result.classrooms}
        totalCount={result.totalCount}
        page={result.page}
        pageSize={result.pageSize}
      />
    </div>
  );
}
