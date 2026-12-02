import { Badge } from "@/shared/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { requireRole } from "@/modules/authentication/auth";
import { StudentPreviewBanner } from "@/modules/learning-content/components/StudentPreviewBanner";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";
import { getAuthorizedMiniGameDetail } from "@/modules/learning-content/service";
import { getMiniGameTemplatePlugin } from "@/modules/mini-games/registry";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherPreviewMiniGameRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const miniGame = await getAuthorizedMiniGameDetail(
    session.userId,
    session.profile.role,
    id
  );

  const plugin = getMiniGameTemplatePlugin(miniGame.game_type);
  const studentPayload = plugin.buildStudentPayload(
    miniGame.config_json as Record<string, unknown>,
    miniGame.game_type
  );

  return (
    <div className="space-y-6">
      <StudentPreviewBanner
        backHref={LEARNING_CONTENT_ROUTES.miniGameDetail(miniGame.id)}
        contentType="Mini-Game"
        status={miniGame.status}
        version={miniGame.version}
      />
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{miniGame.title}</CardTitle>
            <Badge variant="outline">{plugin.label}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          {miniGame.instructions ? (
            <p className="text-muted-foreground">{miniGame.instructions}</p>
          ) : null}

          {studentPayload.template === "multiple_choice" ? (
            <div className="space-y-2">
              {studentPayload.questions.map((q, idx) => (
                <div key={q.id} className="rounded border p-3">
                  <p className="font-medium">
                    {idx + 1}. {q.prompt}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Options: {q.options.join(" · ")}
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          {studentPayload.template === "matching" ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {studentPayload.leftItems.map((item) => (
                <div key={item.id} className="rounded border p-3">
                  <p className="font-medium">{item.label}</p>
                </div>
              ))}
            </div>
          ) : null}

          {studentPayload.template === "sorting" ? (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground capitalize">
                Mode: {studentPayload.mode}
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {studentPayload.items.map((item) => (
                  <div key={item.id} className="rounded border p-3">
                    <p className="font-medium">{item.label}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
