export const BOSS_ROUTES = {
  adminIndex: "/admin/academics/bosses",
  adminCreate: "/admin/academics/bosses/create",
  adminDetail: (id: string) => `/admin/academics/bosses/${id}`,
  adminEdit: (id: string) => `/admin/academics/bosses/${id}/edit`,
} as const;
