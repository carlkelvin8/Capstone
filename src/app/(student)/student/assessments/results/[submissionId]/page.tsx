import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import { ASSESSMENTS_ROUTES } from "@/modules/assessments/routes";
import { getStudentAssessmentResultDetail } from "@/modules/assessments/service";
import { requireRole } from "@/modules/authentication/auth";

interface Props {
  params: Promise<{ submissionId: string }>;
}

export default async function StudentAssessmentResultRoute({ params }: Props) {
  const session = await requireRole(["student", "teacher", "admin"]);
  const { submissionId } = await params;

  const result = await getStudentAssessmentResultDetail(
    session.userId,
    session.profile.role,
    submissionId
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={result.assessmentTitle}
        description={`Attempt #${result.attemptNumber} · Version ${result.assessmentVersion} · Submitted ${new Date(result.submittedAt).toLocaleString()}`}
        primaryAction={
          <Button asChild variant="outline">
            <Link href={ASSESSMENTS_ROUTES.studentHistory}>
              Assessment History
            </Link>
          </Button>
        }
        secondaryMenu={
          result.canRetry && session.profile.role === "student" ? (
            <Button asChild size="sm">
              <Link href={ASSESSMENTS_ROUTES.studentPlay(result.assessmentId)}>
                Retry Assessment
              </Link>
            </Button>
          ) : null
        }
      />

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Verified Academic Result</CardTitle>
            <Badge variant={result.passed ? "default" : "destructive"}>
              {result.passed ? "Passed" : "Needs Review"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="font-medium">
            Score: {result.scorePercent}% ({result.pointsEarned}/
            {result.totalPoints} points) · Required Passing Score:{" "}
            {result.passingScore}%
          </p>
          <p className="text-xs text-muted-foreground">
            Boss Remaining HP ({result.bossBattle.bossName}):{" "}
            {result.bossBattle.bossHp}/{result.bossBattle.bossMaxHp} ·
            Challenger Remaining HP: {result.bossBattle.studentHp}/
            {result.bossBattle.studentMaxHp}
          </p>
        </CardContent>
      </Card>

      {result.outcomes.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Question Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {result.outcomes.map((item, idx) => (
              <div key={item.questionId} className="rounded border p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium">
                    {idx + 1}. {item.prompt}
                  </p>
                  <Badge variant={item.correct ? "default" : "outline"}>
                    {item.correct
                      ? `Correct (+${item.pointsEarned} pt)`
                      : "Incorrect (0 pt)"}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Selected: {item.selectedText}
                </p>
                {result.showExplanations && item.explanation ? (
                  <p className="text-xs text-muted-foreground">
                    Explanation: {item.explanation}
                  </p>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
