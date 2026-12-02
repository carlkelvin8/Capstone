import { redirect } from "next/navigation";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { CHARACTER_ROUTES } from "@/modules/characters/routes";
import { getAuthorizedStudentSelectedCharacter } from "@/modules/characters/service";
import { WorldSelectionGrid } from "@/modules/student/components/WorldSelectionGrid";
import { getStudentWorldsList } from "@/modules/student/service";

export default async function StudentWorldsRoute() {
  const session = await requireRole(["student"]);
  const selectedCharacter = await getAuthorizedStudentSelectedCharacter(
    session.userId,
    session.profile.role
  );

  if (!selectedCharacter) {
    redirect(`${CHARACTER_ROUTES.select}?redirect=/student/worlds`);
  }

  const worlds = await getStudentWorldsList(
    session.userId,
    session.profile.role
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Choose a Learning World"
        description="Select an available academic world to view its learning units, quests, and 2D map."
      />
      <WorldSelectionGrid worlds={worlds} />
    </div>
  );
}
