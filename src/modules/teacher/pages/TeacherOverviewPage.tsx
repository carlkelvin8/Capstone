import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";
import type { UserRole } from "@/shared/supabase/types";
import { TeacherSummaryGrid } from "../components/TeacherSummaryGrid";
import { TEACHER_ROUTES } from "../routes";
import { getTeacherWorkspaceSummary } from "../service";

interface TeacherOverviewPageProps {
  teacherId: string;
  actorRole: UserRole;
}

export async function TeacherOverviewPage({
  teacherId,
  actorRole,
}: TeacherOverviewPageProps) {
  const summary = await getTeacherWorkspaceSummary(teacherId, actorRole);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Teacher Overview"
        description="Monitor assigned classes, enrolled students, published content, and recent activity."
        primaryAction={
          <Button asChild>
            <Link href={TEACHER_ROUTES.classes}>My Classes</Link>
          </Button>
        }
      />
      <TeacherSummaryGrid summary={summary} />
    </div>
  );
}
