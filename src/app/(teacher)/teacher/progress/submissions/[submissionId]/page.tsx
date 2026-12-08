import { notFound } from "next/navigation";
import { AssessmentResultDetailView } from "@/modules/assessments/components/AssessmentResultDetailView";
import { getStudentAssessmentResultDetail } from "@/modules/assessments/service";
import { requireRole } from "@/modules/authentication/auth";
import { PROGRESS_MONITORING_ROUTES } from "@/modules/progress-monitoring/routes";
import { analyticsIdSchema } from "@/modules/progress-monitoring/schemas";
import { canInspectTeacherProgressSubmission } from "@/modules/progress-monitoring/teacher-db";

interface Props {
  params: Promise<{ submissionId: string }>;
  searchParams: Promise<{ studentId?: string }>;
}

export default async function TeacherProgressSubmissionRoute({ params, searchParams }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const [{ submissionId }, query] = await Promise.all([params, searchParams]);
  if (!analyticsIdSchema.safeParse(submissionId).success ||
      !await canInspectTeacherProgressSubmission(session.userId, submissionId)) {
    notFound();
  }

  const result = await getStudentAssessmentResultDetail(session.userId, session.profile.role, submissionId);
  const student = analyticsIdSchema.safeParse(query.studentId);
  return (
    <AssessmentResultDetailView
      result={result}
      backHref={student.success ? PROGRESS_MONITORING_ROUTES.teacherStudent(student.data) : PROGRESS_MONITORING_ROUTES.teacherAssessments}
      backLabel={student.success ? "Student Progress" : "Assessment Analysis"}
    />
  );
}
