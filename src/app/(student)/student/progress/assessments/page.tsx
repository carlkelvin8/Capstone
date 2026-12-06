import Link from "next/link";
import { redirect } from "next/navigation";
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
import { AppError } from "@/shared/errors/app-error";

export default async function StudentAssessmentHistoryRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireRole(["student"]);
  const query = await searchParams;
  const cursor = typeof query.cursor === "string" ? query.cursor : undefined;
  const history = await getStudentAssessmentHistoryList(
    session.userId,
    session.profile.role,
    query.cursor,
  ).catch((error: unknown) => {
    if (error instanceof AppError && error.code === "VALIDATION_ERROR") redirect("/student/progress/assessments");
    throw error;
  });
  const submissions = history.rows;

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

      {history.totalCount === 0 || (history.rows.length === 0 && cursor) ? (
        <EmptyState
          title={history.totalCount === 0 ? "No assessments completed yet" : "No more assessment attempts"}
          description={history.totalCount === 0 ? "Your submitted assessment scores will appear here." : "This page cursor no longer points to an available page."}
          action={cursor ? <Button asChild variant="outline"><Link href="/student/progress/assessments">Return to first page</Link></Button> : undefined}
        />
      ) : (
        <>
        <p role="status" className="text-sm text-muted-foreground">Showing {submissions.length} of {history.totalCount.toLocaleString()} assessment attempts.</p>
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
        {cursor || history.nextCursor ? (
          <nav aria-label="Assessment history pages" className="flex items-center justify-between gap-3">
            {cursor ? <Button asChild variant="outline" size="sm"><Link href="/student/progress/assessments">First page</Link></Button> : <span />}
            <span className="text-sm text-muted-foreground">Newest attempts first</span>
            {history.nextCursor ? <Button asChild variant="outline" size="sm"><Link href={`/student/progress/assessments?cursor=${encodeURIComponent(history.nextCursor)}`}>Next</Link></Button> : <span />}
          </nav>
        ) : null}
        </>
      )}
    </div>
  );
}
