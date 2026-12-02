export const STUDENT_ROUTES = {
  home: "/student/home",
  worlds: "/student/worlds",
  worldDetail: (id: string) => `/student/worlds/${id}`,
  playWorld: (worldId: string) => `/student/play/${worldId}`,
  progress: "/student/progress",
  assessments: "/student/progress/assessments",
  achievements: "/student/progress/achievements",
} as const;
