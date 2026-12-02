import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { ClassroomRosterManager } from "@/modules/classroom-management/components/ClassroomRosterManager";
import { ClassroomSubNav } from "@/modules/classroom-management/components/ClassroomSubNav";
import { classStudentFilterSchema } from "@/modules/classroom-management/schemas";
import { getAuthorizedClassroomStudents } from "@/modules/classroom-management/service";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string; page?: string }>;
}

export default async function TeacherClassStudentsRoute({
  params,
  searchParams,
}: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const raw = await searchParams;
  const filters = classStudentFilterSchema.parse({
    q: raw.q,
    page: raw.page,
  });

  const result = await getAuthorizedClassroomStudents(
    session.userId,
    session.profile.role,
    id,
    filters
  );

  const canManageEnrollment =
    result.classroom.allow_teacher_enrollment ||
    session.profile.role === "admin";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${result.classroom.name} — Students`}
        description="View enrolled students in this classroom."
      />
      <ClassroomSubNav classroomId={result.classroom.id} />
      <ClassroomRosterManager
        classroomId={result.classroom.id}
        canManageEnrollment={canManageEnrollment}
        students={result.students}
        availableStudents={result.availableStudents}
        totalCount={result.totalCount}
        page={result.page}
        pageSize={result.pageSize}
        initialQuery={filters.q}
      />
    </div>
  );
}
