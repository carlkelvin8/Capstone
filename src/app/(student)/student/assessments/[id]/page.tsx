import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import { BossFightQuizRunner } from "@/modules/assessments/components/BossFightQuizRunner";
import { ASSESSMENTS_ROUTES } from "@/modules/assessments/routes";
import { requireRole } from "@/modules/authentication/auth";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function StudentAssessmentPlayRoute({ params }: Props) {
  await requireRole(["student"]);
  const { id } = await params;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assessment"
        description="Complete your boss encounter and review your results."
        primaryAction={
          <Button asChild variant="outline">
            <Link href={ASSESSMENTS_ROUTES.studentIndex}>
              Back to Assessments
            </Link>
          </Button>
        }
      />
      <Card>
        <CardContent className="pt-6">
          <BossFightQuizRunner
            assessmentId={id}
          />
        </CardContent>
      </Card>
    </div>
  );
}
