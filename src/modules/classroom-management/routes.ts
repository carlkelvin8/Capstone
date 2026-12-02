export const CLASSROOM_ROUTES = {
  teacherList: "/teacher/classes",
  detail: (id: string) => `/teacher/classes/${id}`,
  students: (id: string) => `/teacher/classes/${id}/students`,
  assignments: (id: string) => `/teacher/classes/${id}/assignments`,
  progress: (id: string) => `/teacher/classes/${id}/progress`,
} as const;
