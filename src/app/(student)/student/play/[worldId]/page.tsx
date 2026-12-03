import { redirect } from "next/navigation";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { CHARACTER_ROUTES } from "@/modules/characters/routes";
import { getAuthorizedStudentSelectedCharacter } from "@/modules/characters/service";
import { SideScrollingWorldPlayer } from "@/modules/game-engine/components/SideScrollingWorldPlayer";
import { getAuthorizedGameWorldPayload } from "@/modules/game-engine/service";
import { STUDENT_ROUTES } from "@/modules/student/routes";

interface Props {
  params: Promise<{ worldId: string }>;
}

export default async function StudentPlayWorldRoute({ params }: Props) {
  const session = await requireRole(["student"]);
  const { worldId } = await params;

  const selectedCharacter = await getAuthorizedStudentSelectedCharacter(
    session.userId,
    session.profile.role
  );
  if (!selectedCharacter) {
    redirect(
      `${CHARACTER_ROUTES.select}?redirect=${encodeURIComponent(`/student/play/${worldId}`)}`
    );
  }

  const payload = await getAuthorizedGameWorldPayload(
    session.userId,
    session.profile.role,
    worldId
  );

  return (
    <div className="space-y-3">
      <PageHeader
        title={payload.worldTitle}
        description={`${payload.subjectName} — Explore platforms, talk to guides, and complete quests.`}
      />
      <SideScrollingWorldPlayer
        payload={payload}
        exitHref={STUDENT_ROUTES.worldDetail(payload.worldId)}
      />
    </div>
  );
}
