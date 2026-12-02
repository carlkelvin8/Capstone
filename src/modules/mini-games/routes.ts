export const MINI_GAMES_ROUTES = {
  studentIndex: "/student/mini-games",
  studentPlay: (id: string) => `/student/mini-games/${id}`,
} as const;
