import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { MiniGameCmsForm } from "@/modules/learning-content/components/MiniGameCmsForm";
import {
  getAuthorizedMiniGameDetail,
  getTeacherLessons,
} from "@/modules/learning-content/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherEditMiniGameRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const [miniGame, lessons] = await Promise.all([
    getAuthorizedMiniGameDetail(session.userId, session.profile.role, id),
    getTeacherLessons(session.userId, session.profile.role),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${miniGame.title}`}
        description="Update template, challenge items, and publication state."
      />
      <MiniGameCmsForm initial={miniGame} lessons={lessons} />
    </div>
  );
}
