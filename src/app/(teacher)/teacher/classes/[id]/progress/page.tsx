import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { ClassroomProgressTable } from "@/modules/classroom-management/components/ClassroomProgressTable";
import { ClassroomSubNav } from "@/modules/classroom-management/components/ClassroomSubNav";
import { getAuthorizedClassroomProgress } from "@/modules/classroom-management/service";
import { PROGRESS_MONITORING_ROUTES } from "@/modules/progress-monitoring/routes";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherClassProgressRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const result = await getAuthorizedClassroomProgress(
    session.userId,
    session.profile.role,
    id
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${result.classroom.name} — Progress`}
        description="Track quest completions, earned XP, and assessment scores for this classroom."
        primaryAction={
          <Button asChild variant="outline" size="sm">
            <Link href={PROGRESS_MONITORING_ROUTES.teacherClass(result.classroom.id)}>
              Detailed Analytics
            </Link>
          </Button>
        }
      />
      <ClassroomSubNav classroomId={result.classroom.id} />
      <ClassroomProgressTable rows={result.progressRows} />
    </div>
  );
}
