import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";
import { getAuthorizedQuestDetail } from "@/modules/learning-content/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherQuestDetailRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const quest = await getAuthorizedQuestDetail(
    session.userId,
    session.profile.role,
    id
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={quest.title}
        description={quest.description}
        primaryAction={
          <Button asChild>
            <Link href={LEARNING_CONTENT_ROUTES.questEdit(quest.id)}>
              Edit Quest
            </Link>
          </Button>
        }
        secondaryMenu={
          <Button asChild variant="outline">
            <Link href={LEARNING_CONTENT_ROUTES.questPreview(quest.id)}>
              Preview
            </Link>
          </Button>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>Quest Configuration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center gap-3">
            <Badge className="capitalize">{quest.status}</Badge>
            <span className="font-mono text-xs text-muted-foreground">
              Version {quest.version} · {quest.xp_reward} XP
            </span>
          </div>
          {quest.npc_dialogue ? (
            <div>
              <p className="font-medium">NPC Dialogue</p>
              <p className="mt-1 text-muted-foreground">{quest.npc_dialogue}</p>
            </div>
          ) : null}
          <p className="text-muted-foreground">
            Required lessons: {quest.required_lesson_ids.length}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
