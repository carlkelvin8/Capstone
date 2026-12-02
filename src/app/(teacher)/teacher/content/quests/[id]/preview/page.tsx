import { Badge } from "@/shared/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { requireRole } from "@/modules/authentication/auth";
import { StudentPreviewBanner } from "@/modules/learning-content/components/StudentPreviewBanner";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";
import { getAuthorizedQuestDetail } from "@/modules/learning-content/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherPreviewQuestRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const quest = await getAuthorizedQuestDetail(
    session.userId,
    session.profile.role,
    id
  );

  return (
    <div className="space-y-6">
      <StudentPreviewBanner
        backHref={LEARNING_CONTENT_ROUTES.questDetail(quest.id)}
        contentType="Quest"
        status={quest.status}
        version={quest.version}
      />
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{quest.title}</CardTitle>
            <Badge variant="secondary">{quest.xp_reward} XP</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <p className="text-muted-foreground">{quest.description}</p>
          {quest.npc_dialogue ? (
            <div className="rounded-md border bg-muted/30 p-3">
              <p className="font-medium">Guide Dialogue</p>
              <p className="mt-1 italic text-muted-foreground">
                &ldquo;{quest.npc_dialogue}&rdquo;
              </p>
            </div>
          ) : null}
          {quest.instructions ? (
            <div>
              <p className="font-medium">Quest Instructions</p>
              <p className="mt-1 text-muted-foreground">{quest.instructions}</p>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
