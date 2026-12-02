export const PROGRESS_MONITORING_ROUTES = {
  teacherIndex: "/teacher/progress",
  teacherClass: (classId: string) => `/teacher/progress/classes/${classId}`,
  teacherStudent: (studentId: string) => `/teacher/progress/students/${studentId}`,
  teacherAssessments: "/teacher/progress/assessments",
  studentIndex: "/student/progress",
  studentSubject: (subjectId: string) => `/student/progress/subjects/${subjectId}`,
  studentAssessments: "/student/progress/assessments",
  studentAchievements: "/student/progress/achievements",
} as const;
