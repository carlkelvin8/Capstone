import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { ClassroomAssignmentsManager } from "@/modules/classroom-management/components/ClassroomAssignmentsManager";
import { ClassroomSubNav } from "@/modules/classroom-management/components/ClassroomSubNav";
import { getAuthorizedClassroomAssignments } from "@/modules/classroom-management/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherClassAssignmentsRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const result = await getAuthorizedClassroomAssignments(
    session.userId,
    session.profile.role,
    id
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${result.classroom.name} — Assignments`}
        description="Assign published learning units, quests, and assessments to this classroom."
      />
      <ClassroomSubNav classroomId={result.classroom.id} />
      <ClassroomAssignmentsManager
        classroomId={result.classroom.id}
        assignments={result.assignments}
        options={result.options}
      />
    </div>
  );
}
