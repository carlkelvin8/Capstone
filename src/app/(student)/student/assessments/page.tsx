import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { PageHeader } from "@/shared/ui/page-header";
import { ASSESSMENTS_ROUTES } from "@/modules/assessments/routes";
import { getStudentPublishedAssessments } from "@/modules/assessments/service";
import { requireRole } from "@/modules/authentication/auth";

export default async function StudentAssessmentsPage() {
  const session = await requireRole(["student"]);
  const assessments = await getStudentPublishedAssessments(
    session.userId,
    session.profile.role
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assessments"
        description="Test your mastery in Boss-Fight Quizzes and earn verified XP."
        primaryAction={
          <Button asChild variant="outline">
            <Link href={ASSESSMENTS_ROUTES.studentHistory}>
              Attempt History
            </Link>
          </Button>
        }
      />

      {assessments.length === 0 ? (
        <EmptyState
          title="No published assessments available"
          description="Published quizzes assigned by your teachers will appear here."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {assessments.map((item) => {
            const limitReached =
              !item.hasInProgressSession &&
              item.attemptsUsed >= item.maxAttempts;

            return (
              <Card key={item.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base">{item.title}</CardTitle>
                    <Badge
                      variant={
                        item.passed
                          ? "default"
                          : item.hasInProgressSession
                            ? "secondary"
                            : "outline"
                      }
                    >
                      {item.passed
                        ? "Passed"
                        : item.hasInProgressSession
                          ? "In Progress"
                          : item.assessmentType}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p className="text-xs text-muted-foreground">
                    Boss: {item.bossName} · Pass: {item.passingScore}% ·{" "}
                    Attempts: {item.attemptsUsed}/{item.maxAttempts}
                  </p>
                  {item.bestScorePercent !== null ? (
                    <p className="text-xs font-medium">
                      Best Score: {item.bestScorePercent}%
                    </p>
                  ) : null}
                  {limitReached ? (
                    <Badge variant="outline">Max Attempts Reached</Badge>
                  ) : (
                    <Button asChild size="sm" className="w-full">
                      <Link href={ASSESSMENTS_ROUTES.studentPlay(item.id)}>
                        {item.hasInProgressSession
                          ? "Resume Boss Battle"
                          : item.attemptsUsed > 0
                            ? "Retry Assessment"
                            : "Start Boss Battle"}
                      </Link>
                    </Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
