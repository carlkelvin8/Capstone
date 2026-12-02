import { requireRole } from "@/modules/authentication/auth";
import { ProgressMonitoringPage } from "@/modules/progress-monitoring/pages/ProgressMonitoringPage";

interface Props {
  searchParams: Promise<{
    gradeLevelId?: string;
    subjectId?: string;
    classroomId?: string;
    q?: string;
    page?: string;
  }>;
}

export default async function TeacherProgressRoute({ searchParams }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const sp = await searchParams;

  return (
    <ProgressMonitoringPage
      actorId={session.userId}
      actorRole={session.profile.role}
      title="Student Progress & Analytics"
      description="Track class completion rates, verified student mastery, incomplete activities, and assessment trends."
      filters={{
        gradeLevelId: sp.gradeLevelId,
        subjectId: sp.subjectId,
        classroomId: sp.classroomId,
        q: sp.q,
        page: sp.page ? Number(sp.page) : 1,
      }}
    />
  );
}
