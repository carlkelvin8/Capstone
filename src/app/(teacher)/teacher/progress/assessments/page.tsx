import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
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
import { PerformanceTrendBars } from "@/modules/progress-monitoring/components/PerformanceTrendBars";
import { TeacherProgressFilters } from "@/modules/progress-monitoring/components/TeacherProgressFilters";
import { TeacherProgressSubNav } from "@/modules/progress-monitoring/components/TeacherProgressSubNav";
import { PROGRESS_MONITORING_ROUTES } from "@/modules/progress-monitoring/routes";
import { getTeacherAssessmentAnalytics } from "@/modules/progress-monitoring/service";

interface Props {
  searchParams: Promise<{
    gradeLevelId?: string;
    subjectId?: string;
    classroomId?: string;
    assessmentId?: string;
    q?: string;
    page?: string;
  }>;
}

export default async function TeacherAssessmentAnalysisRoute({
  searchParams,
}: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const sp = await searchParams;

  const data = await getTeacherAssessmentAnalytics(
    session.userId,
    session.profile.role,
    {
      gradeLevelId: sp.gradeLevelId,
      subjectId: sp.subjectId,
      classroomId: sp.classroomId,
      assessmentId: sp.assessmentId,
      q: sp.q,
      page: sp.page ? Number(sp.page) : 1,
    }
  );

  const totalPages = Math.max(
    1,
    Math.ceil(data.totalSubmissions / data.pageSize)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assessment Analysis"
        description="Analyze verified student assessment scores, pass rates, and attempt breakdowns."
      />
      <TeacherProgressSubNav />

      <TeacherProgressFilters
        actionPath={PROGRESS_MONITORING_ROUTES.teacherAssessments}
        filters={data.filters}
        current={sp}
        showAssessmentFilter
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Submitted Attempts
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">
              {data.summary.attemptsCount}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Average Score
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">
              {data.summary.averageScorePercent !== null
                ? `${data.summary.averageScorePercent}%`
                : "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Pass Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">
              {data.summary.passRatePercent !== null
                ? `${data.summary.passRatePercent}%`
                : "—"}
            </p>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Performance by Assessment</h2>
        {data.assessmentBreakdowns.length === 0 ? (
          <EmptyState
            title="No graded assessments match these filters"
            description="Assessment breakdowns populate automatically from student submissions."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Assessment</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Students / Attempts</TableHead>
                <TableHead>Avg Score</TableHead>
                <TableHead>Pass Rate</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.assessmentBreakdowns.map((item) => (
                <TableRow key={item.assessmentId}>
                  <TableCell className="font-medium">{item.title}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {item.assessmentType}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {item.uniqueStudents} students · {item.attemptsCount}{" "}
                    attempts
                  </TableCell>
                  <TableCell>
                    {item.averageScorePercent !== null
                      ? `${item.averageScorePercent}%`
                      : "—"}
                  </TableCell>
                  <TableCell>
                    {item.passRatePercent !== null
                      ? `${item.passRatePercent}%`
                      : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">
          Submitted Assessment Records ({data.totalSubmissions})
        </h2>
        {data.submissions.length === 0 ? (
          <EmptyState
            title="No student submissions recorded"
            description="Individual student submissions will appear here once graded."
          />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Assessment</TableHead>
                  <TableHead>Attempt</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Record</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.submissions.map((sub) => (
                  <TableRow key={sub.submissionId}>
                    <TableCell>
                      <Link
                        href={PROGRESS_MONITORING_ROUTES.teacherStudent(
                          sub.studentId
                        )}
                        className="font-medium hover:underline"
                      >
                        {sub.studentName}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {sub.studentEmail}
                      </p>
                    </TableCell>
                    <TableCell>{sub.assessmentTitle}</TableCell>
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
                          href={ASSESSMENTS_ROUTES.studentResult(
                            sub.submissionId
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

            {totalPages > 1 ? (
              <div className="flex justify-end gap-2">
                {data.page > 1 ? (
                  <Button asChild size="sm" variant="outline">
                    <Link
                      href={`${PROGRESS_MONITORING_ROUTES.teacherAssessments}?page=${data.page - 1}`}
                    >
                      Previous
                    </Link>
                  </Button>
                ) : null}
                {data.page < totalPages ? (
                  <Button asChild size="sm" variant="outline">
                    <Link
                      href={`${PROGRESS_MONITORING_ROUTES.teacherAssessments}?page=${data.page + 1}`}
                    >
                      Next
                    </Link>
                  </Button>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Daily Graded Score Trend
          </CardTitle>
          <CardDescription>
            Real daily averages across submitted attempts matching the active
            filters.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PerformanceTrendBars trend={data.trend} />
        </CardContent>
      </Card>
    </div>
  );
}
