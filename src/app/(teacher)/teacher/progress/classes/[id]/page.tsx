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
import { requireRole } from "@/modules/authentication/auth";
import { PerformanceTrendBars } from "@/modules/progress-monitoring/components/PerformanceTrendBars";
import { ProgressPagination } from "@/modules/progress-monitoring/components/ProgressPagination";
import { PROGRESS_MONITORING_ROUTES } from "@/modules/progress-monitoring/routes";
import { getTeacherClassroomAnalytics } from "@/modules/progress-monitoring/service";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string; page?: string; activityPage?: string }>;
}

export default async function TeacherClassAnalyticsRoute({
  params,
  searchParams,
}: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const sp = await searchParams;

  const data = await getTeacherClassroomAnalytics(
    session.userId,
    session.profile.role,
    id,
    {
      q: sp.q,
      page: sp.page ? Number(sp.page) : 1,
      activityPage: sp.activityPage ? Number(sp.activityPage) : 1,
    }
  );

  const path = PROGRESS_MONITORING_ROUTES.teacherClass(data.classroom.id);
  const query = {
    ...(typeof sp.q === "string" && sp.q ? { q: sp.q } : {}),
    page: String(data.page),
    activityPage: String(data.activityPage),
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${data.classroom.name}: Analytics`}
        description={`${data.classroom.subjectName} · ${data.classroom.gradeLevelName}`}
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
              Class Completion Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{data.completionRatePercent}%</p>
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
              {data.averageScorePercent !== null
                ? `${data.averageScorePercent}%`
                : "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Assessment Pass Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">
              {data.passRatePercent !== null ? `${data.passRatePercent}%` : "—"}
            </p>
          </CardContent>
        </Card>
      </div>

      <section id="student-progress" className="scroll-mt-24 space-y-3" aria-labelledby="student-progress-title">
        <h2 id="student-progress-title" className="text-base font-semibold">
          Student Progress ({data.totalStudents})
        </h2>
        {data.studentRows.length === 0 ? (
          <EmptyState
            title="No enrolled students found"
            description="Enroll students into this classroom to monitor progress."
          />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Level / XP</TableHead>
                  <TableHead>Completed Quests</TableHead>
                  <TableHead>Avg Score</TableHead>
                  <TableHead className="text-right">Student Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.studentRows.map((row) => (
                  <TableRow key={row.studentId}>
                    <TableCell>
                      <p className="font-medium">{row.studentName}</p>
                      <p className="text-xs text-muted-foreground">
                        {row.studentEmail}
                      </p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">Lv {row.level}</Badge>{" "}
                      <span className="ml-1 text-xs text-muted-foreground">
                        {row.verifiedXp} XP
                      </span>
                    </TableCell>
                    <TableCell>
                      {row.completedQuests}/{row.totalAssignedQuests} (
                      {row.completionPercent}%)
                    </TableCell>
                    <TableCell>
                      {row.averageScorePercent !== null
                        ? `${row.averageScorePercent}%`
                        : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={PROGRESS_MONITORING_ROUTES.teacherStudent(
                            row.studentId
                          )}
                        >
                          View History
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <ProgressPagination path={path} query={query} section="student-progress" label="students"
              pageParam="page" page={data.page} pageSize={data.pageSize} total={data.totalStudents} />
          </>
        )}
      </section>

      <section id="incomplete-activities" className="scroll-mt-24 space-y-3" aria-labelledby="incomplete-activities-title">
        <h2 id="incomplete-activities-title" className="text-base font-semibold">
          Incomplete Learning Activities ({data.totalIncompleteActivities})
        </h2>
        {data.incompleteActivities.length === 0 ? (
          <EmptyState
            title="All assigned activities completed"
            description="Every enrolled student has completed all target quests for this classroom."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Quest / Activity</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.incompleteActivities.map((item) => (
                <TableRow key={`${item.studentId}-${item.questId}`}>
                  <TableCell className="font-medium">
                    {item.studentName}
                  </TableCell>
                  <TableCell>{item.questTitle}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {item.status.replace("_", " ")}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <ProgressPagination path={path} query={query} section="incomplete-activities" label="incomplete activities"
          pageParam="activityPage" page={data.activityPage} pageSize={data.activityPageSize}
          total={data.totalIncompleteActivities} />
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Classroom Assessment Performance Trend
          </CardTitle>
          <CardDescription>
            Chronological averages from submitted assessments in this class.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PerformanceTrendBars trend={data.trend} />
        </CardContent>
      </Card>
    </div>
  );
}
