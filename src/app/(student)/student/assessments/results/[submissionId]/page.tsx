import { AssessmentResultDetailView } from "@/modules/assessments/components/AssessmentResultDetailView";
import { ASSESSMENTS_ROUTES } from "@/modules/assessments/routes";
import { getStudentAssessmentResultDetail } from "@/modules/assessments/service";
import { requireRole } from "@/modules/authentication/auth";

interface Props {
  params: Promise<{ submissionId: string }>;
}

export default async function StudentAssessmentResultRoute({ params }: Props) {
  const session = await requireRole(["student"]);
  const { submissionId } = await params;
  const result = await getStudentAssessmentResultDetail(session.userId, session.profile.role, submissionId);

  return <AssessmentResultDetailView result={result} backHref={ASSESSMENTS_ROUTES.studentHistory} backLabel="Assessment History" />;
}
