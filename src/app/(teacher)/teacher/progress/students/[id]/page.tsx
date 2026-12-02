import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { PageHeader } from "@/shared/ui/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { ASSESSMENTS_ROUTES } from "@/modules/assessments/routes";
import { requireRole } from "@/modules/authentication/auth";
import { PROGRESS_MONITORING_ROUTES } from "@/modules/progress-monitoring/routes";
import { getTeacherStudentAnalyticsDetail } from "@/modules/progress-monitoring/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherStudentDetailRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;

  const detail = await getTeacherStudentAnalyticsDetail(
    session.userId,
    session.profile.role,
    id
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={detail.student.fullName}
        description={`${detail.student.email} · Level ${detail.level} (${detail.levelTitle}) · ${detail.totalXp} Verified XP`}
        primaryAction={
          <Button asChild variant="outline">
            <Link href={PROGRESS_MONITORING_ROUTES.teacherIndex}>
              Back to Progress
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Quest Completion
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">
              {detail.overallCompletionPercent}%
            </p>
            <p className="text-xs text-muted-foreground">
              {detail.completedQuestsCount} of {detail.totalAssignedQuestsCount}{" "}
              quests completed
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Average Assessment Score
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">
              {detail.assessmentStats.averageScorePercent !== null
                ? `${detail.assessmentStats.averageScorePercent}%`
                : "—"}
            </p>
            <p className="text-xs text-muted-foreground">
              {detail.assessmentStats.attemptsCount} total attempt
              {detail.assessmentStats.attemptsCount === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Verified XP &amp; Level
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">Level {detail.level}</p>
            <p className="text-xs text-muted-foreground">{detail.totalXp} XP</p>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Subject Progress</h2>
        {detail.subjectSummaries.length === 0 ? (
          <EmptyState
            title="No subjects found"
            description="No active subject enrollments shared with your classrooms."
          />
        ) : (
          <div className="divide-y rounded-lg border bg-card">
            {detail.subjectSummaries.map((subj) => (
              <div
                key={subj.subjectId}
                className="flex items-center justify-between px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium">{subj.subjectName}</p>
                  <p className="text-xs text-muted-foreground">
                    {subj.completedQuests} of {subj.totalQuests} quests
                    completed
                  </p>
                </div>
                <Badge variant="secondary">{subj.completionPercent}%</Badge>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">
          Learning Activities ({detail.questActivities.length})
        </h2>
        {detail.questActivities.length === 0 ? (
          <EmptyState
            title="No published quests in shared subjects"
            description="Quest progress appears once published quests are assigned."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Quest</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Lessons</TableHead>
                <TableHead>Challenge / Assessment</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.questActivities.map((act) => (
                <TableRow key={act.questId}>
                  <TableCell className="font-medium">{act.questTitle}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {act.subjectName}
                  </TableCell>
                  <TableCell className="text-xs">
                    {act.completedLessonsCount}/{act.requiredLessonsCount}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {act.miniGameTitle
                      ? `Challenge: ${act.miniGameCompleted ? "Done" : "Pending"}`
                      : "No challenge"}
                    {act.assessmentTitle
                      ? ` · Assessment: ${act.assessmentPassed ? "Passed" : "Pending"}`
                      : ""}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        act.status === "completed" ? "default" : "secondary"
                      }
                      className="capitalize"
                    >
                      {act.status.replace("_", " ")}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">
          Verified Assessment Attempts ({detail.assessmentAttempts.length})
        </h2>
        {detail.assessmentAttempts.length === 0 ? (
          <EmptyState
            title="No assessment submissions yet"
            description="Submitted boss-fight quizzes for this student will appear here."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Assessment</TableHead>
                <TableHead>Attempt</TableHead>
                <TableHead>Score</TableHead>
                <TableHead>Result</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead className="text-right">Breakdown</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.assessmentAttempts.map((sub) => (
                <TableRow key={sub.submissionId}>
                  <TableCell className="font-medium">
                    {sub.assessmentTitle}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    #{sub.attemptNumber} (v{sub.assessmentVersion})
                  </TableCell>
                  <TableCell>{sub.scorePercent}%</TableCell>
                  <TableCell>
                    <Badge variant={sub.passed ? "default" : "destructive"}>
                      {sub.passed ? "Passed" : "Needs Review"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(sub.submittedAt).toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild size="sm" variant="outline">
                      <Link
                        href={ASSESSMENTS_ROUTES.studentResult(sub.submissionId)}
                      >
                        Inspect
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
