import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { requireRole } from "@/modules/authentication/auth";
import { StudentPreviewBanner } from "@/modules/learning-content/components/StudentPreviewBanner";
import { sanitizeQuestionsForStudent } from "@/modules/learning-content/db";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";
import { getAuthorizedAssessmentDetail } from "@/modules/learning-content/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherPreviewAssessmentRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const assessment = await getAuthorizedAssessmentDetail(
    session.userId,
    session.profile.role,
    id
  );
  const studentQuestions = sanitizeQuestionsForStudent(
    assessment.questions ?? []
  );

  return (
    <div className="space-y-6">
      <StudentPreviewBanner
        backHref={LEARNING_CONTENT_ROUTES.assessmentDetail(assessment.id)}
        contentType="Assessment"
        status={assessment.status}
        version={assessment.version}
      />
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>{assessment.title}</CardTitle>
            <Badge variant="outline">
              Boss: {assessment.boss_name ?? "Knowledge Guardian"} · Pass{" "}
              {assessment.passing_score}%
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          {assessment.instructions ? (
            <p className="text-muted-foreground">{assessment.instructions}</p>
          ) : null}
          {studentQuestions.map((q, idx) => (
            <div key={q.id} className="rounded border p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">
                  {idx + 1}. {q.prompt}
                </p>
                <span className="text-xs text-muted-foreground">
                  {q.question_type === "true_false"
                    ? "True or False"
                    : "Multiple Choice"}
                </span>
              </div>
              <ul className="space-y-1 pl-4">
                {q.choices.map((choice, cIdx) => (
                  <li key={cIdx} className="text-muted-foreground">
                    {String.fromCharCode(65 + cIdx)}. {choice}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
