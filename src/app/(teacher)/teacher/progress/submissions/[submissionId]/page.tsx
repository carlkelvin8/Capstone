import { notFound } from "next/navigation";
import { AssessmentResultDetailView } from "@/modules/assessments/components/AssessmentResultDetailView";
import { getStudentAssessmentResultDetail } from "@/modules/assessments/service";
import { requireRole } from "@/modules/authentication/auth";
import { teacherSubmissionBackLink } from "@/modules/progress-monitoring/navigation";
import { analyticsIdSchema } from "@/modules/progress-monitoring/schemas";
import { canInspectTeacherProgressSubmission } from "@/modules/progress-monitoring/teacher-db";

interface Props {
  params: Promise<{ submissionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function TeacherProgressSubmissionRoute({ params, searchParams }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const [{ submissionId }, query] = await Promise.all([params, searchParams]);
  if (!analyticsIdSchema.safeParse(submissionId).success ||
      !await canInspectTeacherProgressSubmission(session.userId, submissionId)) {
    notFound();
  }

  const result = await getStudentAssessmentResultDetail(session.userId, session.profile.role, submissionId);
  const back = teacherSubmissionBackLink(query);
  return (
    <AssessmentResultDetailView
      result={result}
      backHref={back.href}
      backLabel={back.label}
    />
  );
}
