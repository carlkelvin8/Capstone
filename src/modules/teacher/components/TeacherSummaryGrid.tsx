import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { Badge } from "@/shared/ui/badge";
import type { TeacherWorkspaceSummary } from "../db";
import { TEACHER_ROUTES } from "../routes";

interface TeacherSummaryGridProps {
  summary: TeacherWorkspaceSummary;
}

export function TeacherSummaryGrid({ summary }: TeacherSummaryGridProps) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Assigned Classes
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-baseline justify-between">
            <p className="text-2xl font-semibold">
              {summary.assignedClassesCount}
            </p>
            <Link
              href={TEACHER_ROUTES.classes}
              className="text-xs font-medium text-primary hover:underline"
            >
              View
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Enrolled Students
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">
              {summary.enrolledStudentsCount}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Published Content
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-baseline justify-between">
            <p className="text-2xl font-semibold">
              {summary.publishedContentCount}
            </p>
            <Link
              href={TEACHER_ROUTES.content}
              className="text-xs font-medium text-primary hover:underline"
            >
              View
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Avg. Assessment Score
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">
              {summary.averageAssessmentPercent !== null
                ? `${summary.averageAssessmentPercent}%`
                : "—"}
            </p>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Recent Learning Activity</h2>
        {summary.recentActivity.length === 0 ? (
          <EmptyState
            title="No recent learning activity"
            description="Student quest completions and assessment submissions from your classes will appear here."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Activity</TableHead>
                <TableHead>Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {summary.recentActivity.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">
                    {item.studentName}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {item.activityType}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {item.summary}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(item.occurredAt).toLocaleString()}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
