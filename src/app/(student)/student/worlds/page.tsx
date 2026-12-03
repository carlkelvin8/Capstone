import { redirect } from "next/navigation";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { getCharacterDefinition } from "@/modules/characters/registry";
import { CHARACTER_ROUTES } from "@/modules/characters/routes";
import { getAuthorizedStudentSelectedCharacter } from "@/modules/characters/service";
import { WorldSelectionGrid } from "@/modules/student/components/WorldSelectionGrid";
import { getStudentWorldsList } from "@/modules/student/service";
import { PlayHubClient } from "./PlayHubClient";

interface Props {
  searchParams?: Promise<{ mode?: string }>;
}

export default async function StudentWorldsRoute({ searchParams }: Props) {
  const session = await requireRole(["student"]);
  const selectedCharacter = await getAuthorizedStudentSelectedCharacter(
    session.userId,
    session.profile.role
  );

  if (!selectedCharacter) {
    redirect(`${CHARACTER_ROUTES.select}?redirect=/student/worlds`);
  }

  const [worlds, resolvedParams] = await Promise.all([
    getStudentWorldsList(session.userId, session.profile.role),
    searchParams ?? Promise.resolve({}),
  ]);

  const character = getCharacterDefinition(selectedCharacter.slug);
  const rawMode = (resolvedParams as { mode?: string }).mode;
  const initialMode =
    rawMode === "sky-run" || rawMode === "worlds" || rawMode === "open-world"
      ? rawMode
      : "open-world";

  return (
    <div className="space-y-4">
      <PageHeader
        title="Play: Open World & Sky Run"
        description="Embark on the Open World storyline, practice in Sky Run arcade, or explore your classroom Learning Worlds — all in one place."
      />
      <PlayHubClient
        character={character}
        initialMode={initialMode}
        worldsContent={<WorldSelectionGrid worlds={worlds} />}
      />
    </div>
  );
}
