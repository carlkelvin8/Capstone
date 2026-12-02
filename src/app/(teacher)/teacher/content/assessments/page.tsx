import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { setAssessmentStatusAction } from "@/modules/learning-content/actions";
import { CmsFilterBar } from "@/modules/learning-content/components/CmsFilterBar";
import { CmsListTable } from "@/modules/learning-content/components/CmsListTable";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";
import { cmsFilterSchema } from "@/modules/learning-content/schemas";
import { getTeacherAssessmentsCms } from "@/modules/learning-content/service";

interface Props {
  searchParams: Promise<{ q?: string; status?: string }>;
}

export default async function TeacherContentAssessmentsRoute({
  searchParams,
}: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const raw = await searchParams;
  const filters = cmsFilterSchema.parse({ q: raw.q, status: raw.status });
  const assessments = await getTeacherAssessmentsCms(
    session.userId,
    session.profile.role,
    filters
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assessments"
        description="Author diagnostic, formative, and summative questions with passing rules."
        primaryAction={
          <Button asChild>
            <Link href={LEARNING_CONTENT_ROUTES.assessmentCreate}>
              Add Assessment
            </Link>
          </Button>
        }
      />
      <CmsFilterBar
        basePath={LEARNING_CONTENT_ROUTES.assessments}
        placeholder="Search assessments..."
        initialQuery={filters.q}
        initialStatus={filters.status}
      />
      <CmsListTable
        items={assessments.map((a) => ({
          id: a.id,
          title: a.title,
          subtitle: `${a.assessment_type} · Passing ${a.passing_score}%`,
          status: a.status,
          version: a.version,
          detailHref: LEARNING_CONTENT_ROUTES.assessmentDetail(a.id),
          editHref: LEARNING_CONTENT_ROUTES.assessmentEdit(a.id),
          previewHref: LEARNING_CONTENT_ROUTES.assessmentPreview(a.id),
        }))}
        emptyTitle="No assessments authored"
        emptyDescription="Create an assessment with multiple-choice questions and explanations."
        createHref={LEARNING_CONTENT_ROUTES.assessmentCreate}
        createLabel="Add Assessment"
        onStatusChange={setAssessmentStatusAction}
      />
    </div>
  );
}
