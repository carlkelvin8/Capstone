import { requireRole } from "@/modules/authentication/auth";
import { StudentQuestsPage } from "@/modules/quest-engine/pages/StudentQuestsPage";

export default async function StudentQuestsRoute() {
  const session = await requireRole(["student"]);
  return <StudentQuestsPage actorRole={session.profile.role} />;
}
