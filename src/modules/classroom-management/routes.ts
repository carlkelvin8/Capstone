export const CLASSROOM_ROUTES = {
  teacherList: "/teacher/classes",
  detail: (id: string) => `/teacher/classes/${id}`,
  students: (id: string) => `/teacher/classes/${id}/students`,
  attendance: (id: string) => `/teacher/classes/${id}/attendance`,
  assignments: (id: string) => `/teacher/classes/${id}/assignments`,
  progress: (id: string) => `/teacher/classes/${id}/progress`,
} as const;
