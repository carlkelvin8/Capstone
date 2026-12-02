import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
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
import { StudentProgressSubNav } from "@/modules/student/components/StudentProgressSubNav";
import { getStudentAssessmentHistoryList } from "@/modules/student/service";

export default async function StudentAssessmentHistoryRoute() {
  const session = await requireRole(["student"]);
  const submissions = await getStudentAssessmentHistoryList(
    session.userId,
    session.profile.role
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assessment History"
        description="Review your completed assessments, scores, and passing status."
        primaryAction={
          <Button asChild size="sm">
            <Link href={ASSESSMENTS_ROUTES.studentIndex}>
              Browse Assessments
            </Link>
          </Button>
        }
      />
      <StudentProgressSubNav />

      {submissions.length === 0 ? (
        <EmptyState
          title="No assessments completed yet"
          description="Your submitted assessment scores will appear here."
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
              <TableHead className="text-right">Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {submissions.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-medium">
                  {item.assessmentTitle}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  #{item.attemptNumber} (v{item.assessmentVersion})
                </TableCell>
                <TableCell>{item.scorePercent}%</TableCell>
                <TableCell>
                  <Badge variant={item.passed ? "default" : "destructive"}>
                    {item.passed ? "Passed" : "Needs Review"}
                  </Badge>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {new Date(item.submittedAt).toLocaleString()}
                </TableCell>
                <TableCell className="text-right">
                  <Button asChild size="sm" variant="outline">
                    <Link href={ASSESSMENTS_ROUTES.studentResult(item.id)}>
                      View
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
