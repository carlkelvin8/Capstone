import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { MiniGameRunner } from "@/modules/mini-games/components/MiniGameRunner";
import { MINI_GAMES_ROUTES } from "@/modules/mini-games/routes";
import { getAuthorizedMiniGameSession } from "@/modules/mini-games/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function StudentMiniGamePlayRoute({ params }: Props) {
  const session = await requireRole(["student"]);
  const { id } = await params;
  const gameSession = await getAuthorizedMiniGameSession(
    session.userId,
    session.profile.role,
    id
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={gameSession.title}
        description={gameSession.templateLabel}
        primaryAction={
          <Button asChild variant="outline">
            <Link href={gameSession.lessonId ? `/student/lessons/${gameSession.lessonId}` : MINI_GAMES_ROUTES.studentIndex}>{gameSession.lessonId ? "Back to Lesson" : "Back to Challenges"}</Link>
          </Button>
        }
      />
      <Card>
        <CardContent className="pt-6">
          <MiniGameRunner
            miniGameId={gameSession.id}
            title={gameSession.title}
            instructions={gameSession.instructions}
            passingScore={gameSession.passingScore}
            payload={gameSession.payload}
          />
        </CardContent>
      </Card>
    </div>
  );
}
