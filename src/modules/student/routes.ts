export const STUDENT_ROUTES = {
  home: "/student/home",
  attendance: "/student/attendance",
  worlds: "/student/worlds",
  skyRun: "/student/sky-run",
  openWorld: "/student/open-world",
  worldDetail: (id: string) => `/student/worlds/${id}`,
  playWorld: (worldId: string) => `/student/play/${worldId}`,
  progress: "/student/progress",
  assessments: "/student/progress/assessments",
  achievements: "/student/progress/achievements",
} as const;
