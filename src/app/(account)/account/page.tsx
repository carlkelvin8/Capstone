import { requireAuthenticatedSession } from "@/modules/authentication/auth";
import { AccountSettingsPage } from "@/modules/authentication/pages/AccountSettingsPage";
import { getAuthorizedStudentSelectedCharacter } from "@/modules/characters/service";

export default async function AccountSettingsRoute() {
  const session = await requireAuthenticatedSession();
  const selectedCharacter =
    session.profile.role === "student"
      ? await getAuthorizedStudentSelectedCharacter(
          session.userId,
          session.profile.role
        )
      : null;

  return (
    <AccountSettingsPage
      profile={session.profile}
      selectedCharacter={selectedCharacter}
    />
  );
}
