import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { LessonForm } from "@/modules/learning-content/components/LessonForm";
import { getTeacherLearningModules } from "@/modules/learning-content/service";

export default async function TeacherCreateLessonRoute({ searchParams }: {searchParams: Promise<{moduleId?: string}>}) {
  const session = await requireRole(["teacher", "admin"]);
  const units = await getTeacherLearningModules(
    session.userId,
    session.profile.role
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Add Lesson"
        description="Create a guided lesson with instructions, educational images, and resources."
      />
      <LessonForm units={units} moduleId={(await searchParams).moduleId} />
    </div>
  );
}
