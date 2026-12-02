import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { getAvailableBossesForAssessmentConfig } from "@/modules/bosses/service";
import { AssessmentCmsForm } from "@/modules/learning-content/components/AssessmentCmsForm";
import { getAuthorizedAssessmentDetail } from "@/modules/learning-content/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherEditAssessmentRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const [assessment, availableBosses] = await Promise.all([
    getAuthorizedAssessmentDetail(
      session.userId,
      session.profile.role,
      id
    ),
    getAvailableBossesForAssessmentConfig(session.profile.role),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${assessment.title}`}
        description="Update questions, answer choices, passing rules, and publication state."
      />
      <AssessmentCmsForm initial={assessment} availableBosses={availableBosses} />
    </div>
  );
}
