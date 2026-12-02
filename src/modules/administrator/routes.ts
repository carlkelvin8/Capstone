export const ADMIN_ROUTES = {
  overview: "/admin/overview",
  users: "/admin/users",
  userCreate: "/admin/users/create",
  userDetail: (id: string) => `/admin/users/${id}`,
  userEdit: (id: string) => `/admin/users/${id}/edit`,
  academics: "/admin/academics",
  system: "/admin/system",
  auditLogs: "/admin/system/audit-logs",
} as const;
