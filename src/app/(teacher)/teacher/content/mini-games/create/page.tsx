import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { MiniGameCmsForm } from "@/modules/learning-content/components/MiniGameCmsForm";
import { getTeacherLessons } from "@/modules/learning-content/service";

export default async function TeacherCreateMiniGameRoute({searchParams}: {searchParams: Promise<{lessonId?: string}>}) {
  const session = await requireRole(["teacher", "admin"]);
  const lessons = await getTeacherLessons(session.userId, session.profile.role);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Add Mini-Game"
        description="Configure an educational mini-game template with your own learning items."
      />
      <MiniGameCmsForm lessons={lessons} lessonId={(await searchParams).lessonId} />
    </div>
  );
}
