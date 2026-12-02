import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { getAvailableBossesForAssessmentConfig } from "@/modules/bosses/service";
import { AssessmentCmsForm } from "@/modules/learning-content/components/AssessmentCmsForm";

export default async function TeacherCreateAssessmentRoute() {
  const session = await requireRole(["teacher", "admin"]);
  const availableBosses = await getAvailableBossesForAssessmentConfig(
    session.profile.role
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Add Assessment"
        description="Create questions, answer choices, explanations, and passing rules."
      />
      <AssessmentCmsForm availableBosses={availableBosses} />
    </div>
  );
}
