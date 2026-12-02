import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { setQuestStatusAction } from "@/modules/learning-content/actions";
import { CmsFilterBar } from "@/modules/learning-content/components/CmsFilterBar";
import { CmsListTable } from "@/modules/learning-content/components/CmsListTable";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";
import { cmsFilterSchema } from "@/modules/learning-content/schemas";
import { getTeacherQuestsCms } from "@/modules/learning-content/service";

interface Props {
  searchParams: Promise<{ q?: string; status?: string }>;
}

export default async function TeacherContentQuestsRoute({ searchParams }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const raw = await searchParams;
  const filters = cmsFilterSchema.parse({ q: raw.q, status: raw.status });
  const quests = await getTeacherQuestsCms(
    session.userId,
    session.profile.role,
    filters
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quests"
        description="Configure quest objectives, NPC dialogue, required lessons, mini-games, and rewards."
        primaryAction={
          <Button asChild>
            <Link href={LEARNING_CONTENT_ROUTES.questCreate}>Add Quest</Link>
          </Button>
        }
      />
      <CmsFilterBar
        basePath={LEARNING_CONTENT_ROUTES.quests}
        placeholder="Search quests..."
        initialQuery={filters.q}
        initialStatus={filters.status}
      />
      <CmsListTable
        items={quests.map((q) => ({
          id: q.id,
          title: q.title,
          subtitle: `${q.xp_reward} XP`,
          status: q.status,
          version: q.version,
          detailHref: LEARNING_CONTENT_ROUTES.questDetail(q.id),
          editHref: LEARNING_CONTENT_ROUTES.questEdit(q.id),
          previewHref: LEARNING_CONTENT_ROUTES.questPreview(q.id),
        }))}
        emptyTitle="No quests authored"
        emptyDescription="Create a quest linking lessons, challenges, and assessments."
        createHref={LEARNING_CONTENT_ROUTES.questCreate}
        createLabel="Add Quest"
        onStatusChange={setQuestStatusAction}
      />
    </div>
  );
}
