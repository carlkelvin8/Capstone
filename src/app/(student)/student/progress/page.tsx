import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { PROGRESS_MONITORING_ROUTES } from "@/modules/progress-monitoring/routes";
import { getStudentOverallProgressAnalytics } from "@/modules/progress-monitoring/service";
import { StudentProgressSubNav } from "@/modules/student/components/StudentProgressSubNav";
import { STUDENT_ROUTES } from "@/modules/student/routes";

export default async function StudentProgressRoute() {
  const session = await requireRole(["student"]);
  const analytics = await getStudentOverallProgressAnalytics(
    session.userId,
    session.profile.role
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Progress"
        description="Track your verified quest completions, XP, level, subject progress, assessments, and achievements."
      />
      <StudentProgressSubNav />

      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Overall Progress
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">
              {analytics.overallCompletionPercent}%
            </p>
            <p className="text-xs text-muted-foreground">
              {analytics.completedQuestsCount} of {analytics.totalQuestsCount}{" "}
              quests completed
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Level &amp; Verified XP
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">Level {analytics.level}</p>
            <p className="text-xs text-muted-foreground">
              {analytics.totalXp} XP · {analytics.levelTitle}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Assessment Average
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-baseline justify-between">
            <div>
              <p className="text-2xl font-semibold">
                {analytics.assessmentStats.averageScorePercent !== null
                  ? `${analytics.assessmentStats.averageScorePercent}%`
                  : "—"}
              </p>
              <p className="text-xs text-muted-foreground">
                {analytics.assessmentStats.attemptsCount} submitted
              </p>
            </div>
            <Link
              href={STUDENT_ROUTES.assessments}
              className="text-xs font-medium text-primary hover:underline"
            >
              History
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Achievements
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-baseline justify-between">
            <p className="text-2xl font-semibold">
              {analytics.achievementsCount}
            </p>
            <Link
              href={STUDENT_ROUTES.achievements}
              className="text-xs font-medium text-primary hover:underline"
            >
              View
            </Link>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Subject Progress</h2>
        {analytics.subjectSummaries.length === 0 ? (
          <EmptyState
            title="No subject progress yet"
            description="Enroll in a classroom and complete quests to see your subject mastery."
          />
        ) : (
          <div className="divide-y rounded-lg border bg-card">
            {analytics.subjectSummaries.map((subj) => (
              <div
                key={subj.subjectId}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div className="space-y-1">
                  <p className="font-medium">{subj.subjectName}</p>
                  <p className="text-xs text-muted-foreground">
                    {subj.completedQuests} of {subj.totalQuests} quests
                    completed
                    {subj.inProgressQuests > 0
                      ? ` · ${subj.inProgressQuests} in progress`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant="secondary">{subj.completionPercent}%</Badge>
                  <Button asChild size="sm" variant="outline">
                    <Link
                      href={PROGRESS_MONITORING_ROUTES.studentSubject(
                        subj.subjectId
                      )}
                    >
                      View Subject
                    </Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
