import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";
import { getAuthorizedMiniGameDetail } from "@/modules/learning-content/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherMiniGameDetailRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const miniGame = await getAuthorizedMiniGameDetail(
    session.userId,
    session.profile.role,
    id
  );
  const items = miniGame.config_json?.items ?? [];
  const pairs = miniGame.config_json?.pairs ?? [];
  const questions = miniGame.config_json?.questions ?? [];
  const totalConfigured =
    questions.length > 0
      ? questions.length
      : pairs.length > 0
        ? pairs.length
        : items.length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={miniGame.title}
        description={`Template: ${miniGame.game_type.replace("_", " ")}`}
        primaryAction={
          <Button asChild>
            <Link href={LEARNING_CONTENT_ROUTES.miniGameEdit(miniGame.id)}>
              Edit Mini-Game
            </Link>
          </Button>
        }
        secondaryMenu={
          <Button asChild variant="outline">
            <Link href={LEARNING_CONTENT_ROUTES.miniGamePreview(miniGame.id)}>
              Preview
            </Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Challenge Items ({totalConfigured})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center gap-3">
            <Badge className="capitalize">{miniGame.status}</Badge>
            <span className="font-mono text-xs text-muted-foreground">
              Version {miniGame.version} · Passing {miniGame.passing_score ?? 70}%
            </span>
          </div>
          {questions.length > 0 ? (
            <ul className="space-y-2">
              {questions.map((q, idx) => (
                <li key={q.id ?? idx} className="rounded border px-3 py-2">
                  <p className="font-medium">
                    {idx + 1}. {q.prompt}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Correct: {q.options[q.correctIndex] ?? "—"} ({q.options.length}{" "}
                    options)
                  </p>
                </li>
              ))}
            </ul>
          ) : pairs.length > 0 ? (
            <ul className="space-y-2">
              {pairs.map((pair, idx) => (
                <li
                  key={pair.id ?? idx}
                  className="flex justify-between rounded border px-3 py-2"
                >
                  <span className="font-medium">{pair.leftLabel}</span>
                  <span className="text-muted-foreground">{pair.rightLabel}</span>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="space-y-2">
              {items.map((item, idx) => (
                <li
                  key={idx}
                  className="flex justify-between rounded border px-3 py-2"
                >
                  <span className="font-medium">{item.prompt}</span>
                  <span className="text-muted-foreground">{item.answer}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
