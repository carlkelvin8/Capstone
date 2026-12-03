import Link from "next/link";
import { BookOpen, LayoutGrid } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { DashboardHero } from "@/shared/ui/dashboard";
import type { UserRole } from "@/shared/supabase/types";
import { TeacherDashboard } from "../components/TeacherDashboard";
import { TEACHER_ROUTES } from "../routes";
import { getTeacherWorkspaceSummary } from "../service";

interface TeacherOverviewPageProps {
  teacherId: string;
  actorRole: UserRole;
  page?: number;
}

export async function TeacherOverviewPage({
  teacherId,
  actorRole,
  page = 1,
}: TeacherOverviewPageProps) {
  const summary = await getTeacherWorkspaceSummary(teacherId, actorRole);

  return (
    <div className="space-y-6">
      <DashboardHero
        eyebrow="Teacher workspace"
        title="Teacher Overview"
        description="Monitor your classes, track student mastery, and see which learning content is live for your learners."
        actions={
          <>
            <Button asChild>
              <Link href={TEACHER_ROUTES.classes}>
                <LayoutGrid className="mr-1.5 h-4 w-4" aria-hidden="true" />
                My Classes
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={TEACHER_ROUTES.content}>
                <BookOpen className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Learning Content
              </Link>
            </Button>
          </>
        }
      />
      <TeacherDashboard summary={summary} page={page} />
    </div>
  );
}
