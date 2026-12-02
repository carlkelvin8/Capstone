import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { setUnitStatusAction } from "@/modules/learning-content/actions";
import { CmsFilterBar } from "@/modules/learning-content/components/CmsFilterBar";
import { CmsListTable } from "@/modules/learning-content/components/CmsListTable";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";
import { cmsFilterSchema } from "@/modules/learning-content/schemas";
import { getTeacherLearningModules } from "@/modules/learning-content/service";

interface Props {
  searchParams: Promise<{ q?: string; status?: string }>;
}

export default async function TeacherUnitsRoute({ searchParams }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const raw = await searchParams;
  const filters = cmsFilterSchema.parse({ q: raw.q, status: raw.status });
  const units = await getTeacherLearningModules(
    session.userId,
    session.profile.role,
    filters
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Learning Units"
        description="Organize academic topics with learning objectives and game world links."
        primaryAction={
          <Button asChild>
            <Link href={LEARNING_CONTENT_ROUTES.unitCreate}>Add Learning Unit</Link>
          </Button>
        }
      />
      <CmsFilterBar
        basePath={LEARNING_CONTENT_ROUTES.units}
        placeholder="Search learning units..."
        initialQuery={filters.q}
        initialStatus={filters.status}
      />
      <CmsListTable
        items={units.map((u) => ({
          id: u.id,
          title: u.title,
          subtitle: u.summary,
          status: u.status,
          version: u.version,
          detailHref: LEARNING_CONTENT_ROUTES.unitDetail(u.id),
          editHref: LEARNING_CONTENT_ROUTES.unitEdit(u.id),
          previewHref: LEARNING_CONTENT_ROUTES.unitPreview(u.id),
        }))}
        emptyTitle="No learning units yet"
        emptyDescription="Create your first learning unit to organize lessons and quests."
        createHref={LEARNING_CONTENT_ROUTES.unitCreate}
        createLabel="Add Learning Unit"
        onStatusChange={setUnitStatusAction}
      />
    </div>
  );
}
