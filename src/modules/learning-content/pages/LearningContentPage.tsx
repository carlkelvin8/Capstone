import { PageHeader } from "@/shared/ui/page-header";
import type { UserRole } from "@/shared/supabase/types";
import { getTeacherLearningModules } from "../service";
import { LearningModulesTable } from "../components/LearningModulesTable";

interface LearningContentPageProps {
  teacherId: string;
  actorRole: UserRole;
}

export async function LearningContentPage({
  teacherId,
  actorRole,
}: LearningContentPageProps) {
  const modules = await getTeacherLearningModules(teacherId, actorRole);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Learning Content Management"
        description="Author curriculum-aligned K–12 learning modules and lessons."
      />
      <LearningModulesTable modules={modules} />
    </div>
  );
}
