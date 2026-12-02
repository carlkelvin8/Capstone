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
import { getTeacherAssessmentPerformance } from "@/modules/assessments/service";
import { requireRole } from "@/modules/authentication/auth";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";
import { getAuthorizedAssessmentDetail } from "@/modules/learning-content/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherAssessmentDetailRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;

  const [assessment, performance] = await Promise.all([
    getAuthorizedAssessmentDetail(session.userId, session.profile.role, id),
    getTeacherAssessmentPerformance(session.userId, session.profile.role, id),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={assessment.title}
        description={`${assessment.assessment_type} · Passing ${assessment.passing_score}% · Max ${assessment.max_attempts} attempts · Boss: ${assessment.boss_name ?? "Knowledge Guardian"}`}
        primaryAction={
          <Button asChild>
            <Link href={LEARNING_CONTENT_ROUTES.assessmentEdit(assessment.id)}>
              Edit Assessment
            </Link>
          </Button>
        }
        secondaryMenu={
          <Button asChild variant="outline">
            <Link
              href={LEARNING_CONTENT_ROUTES.assessmentPreview(assessment.id)}
            >
              Preview
            </Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>
            Questions ({assessment.questions?.length ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <Badge className="capitalize">{assessment.status}</Badge>
            <span className="font-mono text-xs text-muted-foreground">
              Version {assessment.version}
            </span>
            <span className="text-xs text-muted-foreground">
              Explanations:{" "}
              {assessment.show_explanations ?? true ? "Enabled" : "Hidden"} ·{" "}
              {assessment.xp_reward ?? 50} XP
            </span>
          </div>
          {(assessment.questions ?? []).map((q, idx) => (
            <div key={q.id} className="rounded border p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">
                  {idx + 1}. {q.prompt}
                </p>
                <Badge variant="outline" className="text-xs">
                  {q.question_type === "true_false"
                    ? "True / False"
                    : "Multiple Choice"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {q.options_json.length} choices · Correct:{" "}
                {q.options_json[q.correct_option_index] ??
                  `Option #${q.correct_option_index + 1}`}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Student Assessment Performance</CardTitle>
            <span className="text-xs text-muted-foreground">
              {performance.totalAttempts} attempts · {performance.uniqueStudents}{" "}
              students ·{" "}
              {performance.averageScorePercent !== null
                ? `Avg ${performance.averageScorePercent}%`
                : "No scores yet"}
            </span>
          </div>
        </CardHeader>
        <CardContent>
          {performance.attempts.length === 0 ? (
            <EmptyState
              title="No student submissions yet"
              description="Verified student attempts and versioned scores will appear here."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Attempt / Version</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Submitted</TableHead>
                  <TableHead className="text-right">Breakdown</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {performance.attempts.map((row) => (
                  <TableRow key={row.submissionId}>
                    <TableCell>
                      <p className="font-medium">{row.studentName}</p>
                      <p className="text-xs text-muted-foreground">
                        {row.studentEmail}
                      </p>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      Attempt #{row.attemptNumber} (v{row.assessmentVersion})
                    </TableCell>
                    <TableCell>
                      {row.scorePercent}% ({row.pointsEarned}/{row.totalPoints})
                    </TableCell>
                    <TableCell>
                      <Badge variant={row.passed ? "default" : "destructive"}>
                        {row.passed ? "Passed" : "Needs Review"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(row.submittedAt).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={ASSESSMENTS_ROUTES.studentResult(
                            row.submissionId
                          )}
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
        </CardContent>
      </Card>
    </div>
  );
}
