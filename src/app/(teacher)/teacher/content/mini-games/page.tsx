import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { setMiniGameStatusAction } from "@/modules/learning-content/actions";
import { CmsFilterBar } from "@/modules/learning-content/components/CmsFilterBar";
import { CmsListTable } from "@/modules/learning-content/components/CmsListTable";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";
import { cmsFilterSchema } from "@/modules/learning-content/schemas";
import { getTeacherMiniGamesCms } from "@/modules/learning-content/service";

interface Props {
  searchParams: Promise<{ q?: string; status?: string }>;
}

export default async function TeacherMiniGamesRoute({ searchParams }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const raw = await searchParams;
  const filters = cmsFilterSchema.parse({ q: raw.q, status: raw.status });
  const miniGames = await getTeacherMiniGamesCms(
    session.userId,
    session.profile.role,
    filters
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mini-Games"
        description="Configure interactive matching, sorting, sequencing, and quiz templates."
        primaryAction={
          <Button asChild>
            <Link href={LEARNING_CONTENT_ROUTES.miniGameCreate}>
              Add Mini-Game
            </Link>
          </Button>
        }
      />
      <CmsFilterBar
        basePath={LEARNING_CONTENT_ROUTES.miniGames}
        placeholder="Search mini-games..."
        initialQuery={filters.q}
        initialStatus={filters.status}
      />
      <CmsListTable
        items={miniGames.map((g) => ({
          id: g.id,
          title: g.title,
          subtitle: g.game_type.replace("_", " "),
          status: g.status,
          version: g.version,
          detailHref: LEARNING_CONTENT_ROUTES.miniGameDetail(g.id),
          editHref: LEARNING_CONTENT_ROUTES.miniGameEdit(g.id),
          previewHref: LEARNING_CONTENT_ROUTES.miniGamePreview(g.id),
        }))}
        emptyTitle="No mini-games configured"
        emptyDescription="Create interactive learning challenges using guided templates."
        createHref={LEARNING_CONTENT_ROUTES.miniGameCreate}
        createLabel="Add Mini-Game"
        onStatusChange={setMiniGameStatusAction}
      />
    </div>
  );
}
