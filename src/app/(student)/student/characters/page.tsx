import { requireRole } from "@/modules/authentication/auth";
import { CharacterSelectionPage } from "@/modules/characters/components/CharacterSelectionPage";
import { getCharacterSelectionPageData } from "@/modules/characters/service";

interface Props {
  searchParams: Promise<{ redirect?: string }>;
}

export default async function StudentCharacterSelectionRoute({
  searchParams,
}: Props) {
  const session = await requireRole(["student"]);
  const sp = await searchParams;
  const data = await getCharacterSelectionPageData(
    session.userId,
    session.profile.role
  );

  return (
    <CharacterSelectionPage
      characters={data.characters}
      initialSelectedId={data.selectedCharacter?.dbId ?? null}
      hasActiveAssessmentSession={data.hasActiveAssessmentSession}
      redirectAfterSelect={sp.redirect ?? null}
    />
  );
}
