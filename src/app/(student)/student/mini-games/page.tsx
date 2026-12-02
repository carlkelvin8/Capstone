import { requireRole } from "@/modules/authentication/auth";
import { StudentMiniGamesPage } from "@/modules/mini-games/pages/StudentMiniGamesPage";

export default async function StudentMiniGamesRoute() {
  const session = await requireRole(["student"]);
  return <StudentMiniGamesPage actorRole={session.profile.role} />;
}
