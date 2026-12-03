import Link from "next/link";
import { QuestTrail } from "@/modules/student/components/QuestTrail";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { STUDENT_ROUTES } from "@/modules/student/routes";
import { getAuthorizedStudentWorldDetail } from "@/modules/student/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function StudentWorldDetailRoute({ params }: Props) {
  const session = await requireRole(["student"]);
  const { id } = await params;
  const detail = await getAuthorizedStudentWorldDetail(
    session.userId,
    session.profile.role,
    id
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={detail.world.title}
        description={`${detail.world.subjectName} — ${detail.world.description ?? "Explore learning quests in 2D."}`}
        primaryAction={
          <Button asChild size="lg">
            <Link href={STUDENT_ROUTES.playWorld(detail.world.id)}>
              Launch 2D World
            </Link>
          </Button>
        }
      />

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">
            Learning Units ({detail.units.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/student/quests">Quests</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/student/mini-games">Mini-Games</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/student/assessments">Assessments</Link>
            </Button>
          </div>
        </div>
        {detail.units.length === 0 ? (
          <EmptyState
            title="No learning units published yet"
            description="Learning units linked to this world or subject will appear here."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {detail.units.map((unit) => (
              <Card key={unit.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">{unit.title}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">{unit.summary}</p>
                  {unit.lessons.length > 0 ? (
                    <div className="space-y-1.5 border-t pt-2.5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Lessons ({unit.lessons.length})
                      </p>
                      <ul className="space-y-1 text-xs">
                        {unit.lessons.map((lesson) => (
                          <li
                            key={lesson.id}
                            className="flex items-center justify-between gap-2 rounded bg-muted/40 px-2.5 py-1.5"
                          >
                            <span className="font-medium text-foreground">
                              {lesson.title}
                            </span>
                            <span className="shrink-0 text-muted-foreground">
                              {lesson.estimatedMinutes} min
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">
          Available Quests ({detail.quests.length})
        </h2>
        {detail.quests.length === 0 ? (
          <EmptyState
            title="No quests published yet"
            description="Quests linked to this world will appear here."
          />
        ) : (
          <QuestTrail quests={detail.quests} playHref={STUDENT_ROUTES.playWorld(detail.world.id)}/>
        )}
      </section>
    </div>
  );
}
