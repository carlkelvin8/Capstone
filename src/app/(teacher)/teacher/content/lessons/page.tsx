import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { setLessonStatusAction } from "@/modules/learning-content/actions";
import { CmsFilterBar } from "@/modules/learning-content/components/CmsFilterBar";
import { CmsListTable } from "@/modules/learning-content/components/CmsListTable";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";
import { cmsFilterSchema } from "@/modules/learning-content/schemas";
import { getTeacherLessons } from "@/modules/learning-content/service";

interface Props {
  searchParams: Promise<{ q?: string; status?: string }>;
}

export default async function TeacherLessonsRoute({ searchParams }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const raw = await searchParams;
  const filters = cmsFilterSchema.parse({ q: raw.q, status: raw.status });
  const lessons = await getTeacherLessons(
    session.userId,
    session.profile.role,
    filters
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lessons"
        description="Author guided lessons with structured text, instructions, images, and approved links."
        primaryAction={
          <Button asChild>
            <Link href={LEARNING_CONTENT_ROUTES.lessonCreate}>Add Lesson</Link>
          </Button>
        }
      />
      <CmsFilterBar
        basePath={LEARNING_CONTENT_ROUTES.lessons}
        placeholder="Search lessons..."
        initialQuery={filters.q}
        initialStatus={filters.status}
      />
      <CmsListTable
        items={lessons.map((l) => ({
          id: l.id,
          title: l.title,
          subtitle: `${l.estimated_minutes} min · Order #${l.order_index}`,
          status: l.status,
          version: l.version,
          detailHref: LEARNING_CONTENT_ROUTES.lessonDetail(l.id),
          editHref: LEARNING_CONTENT_ROUTES.lessonEdit(l.id),
          previewHref: LEARNING_CONTENT_ROUTES.lessonPreview(l.id),
        }))}
        emptyTitle="No lessons yet"
        emptyDescription="Create guided lessons inside your learning units."
        createHref={LEARNING_CONTENT_ROUTES.lessonCreate}
        createLabel="Add Lesson"
        onStatusChange={setLessonStatusAction}
      />
    </div>
  );
}
