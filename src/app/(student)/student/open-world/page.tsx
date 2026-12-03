import { requireRole } from "@/modules/authentication/auth";
import { getCharacterDefinition } from "@/modules/characters/registry";
import { getAuthorizedStudentSelectedCharacter } from "@/modules/characters/service";
import { OpenWorldClient } from "./OpenWorldClient";

export default async function StudentOpenWorldRoute() {
  const session = await requireRole(["student"]);
  const stored = await getAuthorizedStudentSelectedCharacter(
    session.userId,
    session.profile.role
  );
  const character = getCharacterDefinition(stored?.slug ?? "swordsman");

  return <OpenWorldClient character={character} />;
}
