import { requireRole } from "@/modules/authentication/auth";
import { getCharacterDefinition } from "@/modules/characters/registry";
import { getAuthorizedStudentSelectedCharacter } from "@/modules/characters/service";
import { SkyRunClient } from "./SkyRunClient";

export default async function StudentSkyRunRoute() {
  const session = await requireRole(["student"]);
  const stored = await getAuthorizedStudentSelectedCharacter(
    session.userId,
    session.profile.role
  );
  const character = getCharacterDefinition(stored?.slug ?? "swordsman");

  return <SkyRunClient character={character} />;
}
