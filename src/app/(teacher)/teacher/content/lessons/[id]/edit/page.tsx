import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { LessonForm } from "@/modules/learning-content/components/LessonForm";
import {
  getAuthorizedLessonDetail,
  getTeacherLearningModules,
} from "@/modules/learning-content/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherEditLessonRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const [lesson, units] = await Promise.all([
    getAuthorizedLessonDetail(session.userId, session.profile.role, id),
    getTeacherLearningModules(session.userId, session.profile.role),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${lesson.title}`}
        description="Update lesson instructions, content, media, and publication state."
      />
      <LessonForm initial={lesson} units={units} />
    </div>
  );
}
