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
import { getStudentSubjectProgressDetail } from "@/modules/progress-monitoring/service";
import { StudentProgressSubNav } from "@/modules/student/components/StudentProgressSubNav";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function StudentSubjectProgressRoute({ params }: Props) {
  const session = await requireRole(["student"]);
  const { id } = await params;

  const detail = await getStudentSubjectProgressDetail(
    session.userId,
    session.profile.role,
    id
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${detail.subject.name} — Progress`}
        description={
          detail.subject.description ??
          "Track your quest milestones and graded assessments in this subject."
        }
        primaryAction={
          <Button asChild variant="outline" size="sm">
            <Link href={PROGRESS_MONITORING_ROUTES.studentIndex}>
              Back to My Progress
            </Link>
          </Button>
        }
      />
      <StudentProgressSubNav />

      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base">Subject Mastery</CardTitle>
            <Badge variant="secondary">{detail.completionPercent}%</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${detail.completionPercent}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {detail.completedQuests} of {detail.totalQuests} published quests
            completed
          </p>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">
          Learning Quests ({detail.activities.length})
        </h2>
        {detail.activities.length === 0 ? (
          <EmptyState
            title="No published quests in this subject yet"
            description="Quests linked to this subject will appear once published."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Quest</TableHead>
                <TableHead>Lessons</TableHead>
                <TableHead>Challenge</TableHead>
                <TableHead>Assessment</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.activities.map((act) => (
                <TableRow key={act.questId}>
                  <TableCell>
                    <p className="font-medium">{act.questTitle}</p>
                    {act.worldTitle ? (
                      <p className="text-xs text-muted-foreground">
                        World: {act.worldTitle}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-xs">
                    {act.completedLessonsCount}/{act.requiredLessonsCount}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {act.miniGameTitle
                      ? act.miniGameCompleted
                        ? "Completed"
                        : "Pending"
                      : "—"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {act.assessmentTitle
                      ? act.assessmentPassed
                        ? "Passed"
                        : "Pending"
                      : "—"}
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

      {detail.assessments.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-base font-semibold">
            Subject Assessment Attempts ({detail.assessments.length})
          </h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Assessment</TableHead>
                <TableHead>Attempt</TableHead>
                <TableHead>Score</TableHead>
                <TableHead>Result</TableHead>
                <TableHead className="text-right">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.assessments.map((sub) => (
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
                  <TableCell className="text-right">
                    <Button asChild size="sm" variant="outline">
                      <Link
                        href={ASSESSMENTS_ROUTES.studentResult(sub.submissionId)}
                      >
                        View
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      ) : null}
    </div>
  );
}
