export const ASSESSMENTS_ROUTES = {
  teacherIndex: "/teacher/assessments",
  studentIndex: "/student/assessments",
  studentPlay: (assessmentId: string) => `/student/assessments/${assessmentId}`,
  studentResult: (submissionId: string) =>
    `/student/assessments/results/${submissionId}`,
  studentHistory: "/student/progress/assessments",
} as const;
