import { PROGRESS_MONITORING_ROUTES } from "./routes";
import { analyticsIdSchema, teacherProgressFilterSchema, teacherStudentDetailPageSchema } from "./schemas";

export function assessmentAnalysisQuery(raw: Record<string, unknown>): Record<string, string> {
  const { gradeLevelId, subjectId, classroomId, assessmentId, q, page } = teacherProgressFilterSchema.parse(raw);
  return {
    ...(gradeLevelId ? { gradeLevelId } : {}),
    ...(subjectId ? { subjectId } : {}),
    ...(classroomId ? { classroomId } : {}),
    ...(assessmentId ? { assessmentId } : {}),
    ...(q ? { q } : {}),
    page: String(page),
  };
}

export function teacherSubmissionHref(submissionId: string, query: Record<string, string>): string {
  return `${PROGRESS_MONITORING_ROUTES.teacherSubmission(submissionId)}?${new URLSearchParams(query)}`;
}

export function teacherSubmissionBackLink(query: Record<string, unknown>): { href: string; label: string } {
  const student = analyticsIdSchema.safeParse(query.studentId);
  if (student.success) {
    const { questPage, attemptPage } = teacherStudentDetailPageSchema.parse(query);
    const params = new URLSearchParams({ questPage: String(questPage), attemptPage: String(attemptPage) });
    return {
      href: `${PROGRESS_MONITORING_ROUTES.teacherStudent(student.data)}?${params}#assessment-attempts`,
      label: "Student Progress",
    };
  }

  return {
    href: `${PROGRESS_MONITORING_ROUTES.teacherAssessments}?${new URLSearchParams(assessmentAnalysisQuery(query))}#assessment-attempts`,
    label: "Assessment Analysis",
  };
}
