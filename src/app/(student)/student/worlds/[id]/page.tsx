import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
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
        <h2 className="text-base font-semibold">
          Learning Units ({detail.units.length})
        </h2>
        {detail.units.length === 0 ? (
          <EmptyState
            title="No learning units published yet"
            description="Learning units linked to this world will appear here."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {detail.units.map((unit) => (
              <Card key={unit.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">{unit.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{unit.summary}</p>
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
          <div className="divide-y rounded-lg border bg-card">
            {detail.quests.map((quest) => (
              <div
                key={quest.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium">{quest.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {quest.description}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{quest.xp_reward} XP</Badge>
                  <Badge
                    variant={
                      quest.progressStatus === "completed"
                        ? "default"
                        : "secondary"
                    }
                    className="capitalize"
                  >
                    {quest.progressStatus.replace("_", " ")}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
