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
import type { UserRole } from "@/shared/supabase/types";
import { PerformanceTrendBars } from "../components/PerformanceTrendBars";
import { TeacherProgressFilters } from "../components/TeacherProgressFilters";
import { TeacherProgressSubNav } from "../components/TeacherProgressSubNav";
import { PROGRESS_MONITORING_ROUTES } from "../routes";
import type { TeacherProgressFilterInput } from "../schemas";
import { getTeacherProgressOverview } from "../service";

interface ProgressMonitoringPageProps {
  actorId: string;
  actorRole: UserRole;
  title: string;
  description: string;
  filters?: Partial<TeacherProgressFilterInput>;
}

function buildPageHref(
  basePath: string,
  filters: Partial<TeacherProgressFilterInput>,
  page: number
) {
  const sp = new URLSearchParams();
  if (filters.gradeLevelId) sp.set("gradeLevelId", filters.gradeLevelId);
  if (filters.subjectId) sp.set("subjectId", filters.subjectId);
  if (filters.classroomId) sp.set("classroomId", filters.classroomId);
  if (filters.q) sp.set("q", filters.q);
  sp.set("page", String(page));
  return `${basePath}?${sp.toString()}`;
}

export async function ProgressMonitoringPage({
  actorId,
  actorRole,
  title,
  description,
  filters = {},
}: ProgressMonitoringPageProps) {
  const overview = await getTeacherProgressOverview(
    actorId,
    actorRole,
    filters
  );

  const totalPages = Math.max(
    1,
    Math.ceil(overview.totalStudentsMatched / overview.pageSize)
  );

  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />
      <TeacherProgressSubNav />

      <TeacherProgressFilters
        actionPath={PROGRESS_MONITORING_ROUTES.teacherIndex}
        filters={overview.filters}
        current={filters}
      />

      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Assigned Classes
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{overview.totalClasses}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Enrolled Students
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{overview.totalStudents}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Class Completion Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">
              {overview.overallCompletionRatePercent}%
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Avg Assessment Score
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">
              {overview.overallAverageScorePercent !== null
                ? `${overview.overallAverageScorePercent}%`
                : "—"}
            </p>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Classroom Completion Rates</h2>
        {overview.classroomSummaries.length === 0 ? (
          <EmptyState
            title="No assigned classrooms match these filters"
            description="Adjust your filters or assign classrooms to track completion rates."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Classroom</TableHead>
                <TableHead>Subject / Grade</TableHead>
                <TableHead>Students</TableHead>
                <TableHead>Completion</TableHead>
                <TableHead>Incomplete Quests</TableHead>
                <TableHead>Avg Score</TableHead>
                <TableHead className="text-right">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {overview.classroomSummaries.map((cls) => (
                <TableRow key={cls.classroomId}>
                  <TableCell className="font-medium">
                    {cls.classroomName}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {cls.subjectName} · {cls.gradeLevelName}
                  </TableCell>
                  <TableCell>{cls.enrolledStudentsCount}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-20 overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full bg-primary"
                          style={{ width: `${cls.completionRatePercent}%` }}
                        />
                      </div>
                      <span className="text-xs font-medium">
                        {cls.completionRatePercent}%
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {cls.incompleteActivitiesCount} remaining
                  </TableCell>
                  <TableCell>
                    {cls.averageScorePercent !== null
                      ? `${cls.averageScorePercent}%`
                      : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild size="sm" variant="outline">
                      <Link
                        href={PROGRESS_MONITORING_ROUTES.teacherClass(
                          cls.classroomId
                        )}
                      >
                        Analyze
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">
            Student Progress ({overview.totalStudentsMatched})
          </h2>
        </div>

        {overview.studentRows.length === 0 ? (
          <EmptyState
            title="No enrolled students found"
            description="Student progress summaries appear once students enroll in your classrooms."
          />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Level / Verified XP</TableHead>
                  <TableHead>Completed Quests</TableHead>
                  <TableHead>Incomplete</TableHead>
                  <TableHead>Avg Score</TableHead>
                  <TableHead className="text-right">Student View</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {overview.studentRows.map((row) => (
                  <TableRow key={row.studentId}>
                    <TableCell>
                      <p className="font-medium">{row.studentName}</p>
                      <p className="text-xs text-muted-foreground">
                        {row.classroomNames.join(", ")}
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
                    <TableCell className="text-xs text-muted-foreground">
                      {row.incompleteQuests}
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
                          Details
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {totalPages > 1 ? (
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Page {overview.page} of {totalPages}
                </span>
                <div className="flex gap-2">
                  {overview.page > 1 ? (
                    <Button asChild size="sm" variant="outline">
                      <Link
                        href={buildPageHref(
                          PROGRESS_MONITORING_ROUTES.teacherIndex,
                          filters,
                          overview.page - 1
                        )}
                      >
                        Previous
                      </Link>
                    </Button>
                  ) : null}
                  {overview.page < totalPages ? (
                    <Button asChild size="sm" variant="outline">
                      <Link
                        href={buildPageHref(
                          PROGRESS_MONITORING_ROUTES.teacherIndex,
                          filters,
                          overview.page + 1
                        )}
                      >
                        Next
                      </Link>
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </>
        )}
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Verified Assessment Score Trend
          </CardTitle>
          <CardDescription>
            Daily averages from submitted assessments. Completion rate equals
            verified completed quests divided by expected assigned/subject
            quests across enrolled students.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PerformanceTrendBars trend={overview.trend} />
        </CardContent>
      </Card>
    </div>
  );
}
