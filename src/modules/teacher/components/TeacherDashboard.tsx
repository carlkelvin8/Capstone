import Link from "next/link";
import {
  Award,
  BookOpenCheck,
  CheckCircle2,
  GraduationCap,
  Users,
} from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { BarChart, LineChart, PieChart } from "@/shared/ui/charts";
import { DashboardPanel, StatCard } from "@/shared/ui/dashboard";
import { EmptyState } from "@/shared/ui/empty-state";
import { PaginationNav } from "@/shared/ui/pagination-nav";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { cn } from "@/shared/utils/cn";
import { paginate } from "@/shared/utils/paginate";
import type { TeacherWorkspaceSummary } from "../db";
import { TEACHER_ROUTES } from "../routes";

interface TeacherDashboardProps {
  summary: TeacherWorkspaceSummary;
  page: number;
  pageSize?: number;
}

const QUEST_SLICE_COLORS: Record<string, string> = {
  Completed: "#34d399",
  "In progress": "#38bdf8",
  "Not started": "#fbbf24",
  Locked: "#94a3b8",
};

export function TeacherDashboard({
  summary,
  page,
  pageSize = 10,
}: TeacherDashboardProps) {
  const feed = paginate(summary.recentActivity, page, pageSize);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Assigned classes"
          value={summary.assignedClassesCount}
          hint="Active classrooms you teach"
          icon={<GraduationCap className="h-5 w-5" />}
          tone="blue"
          href={TEACHER_ROUTES.classes}
          hrefLabel="Manage classes"
        />
        <StatCard
          label="Enrolled students"
          value={summary.enrolledStudentsCount}
          hint="Across all your classes"
          icon={<Users className="h-5 w-5" />}
          tone="green"
          href={TEACHER_ROUTES.progress}
          hrefLabel="Student progress"
        />
        <StatCard
          label="Published content"
          value={summary.publishedContentCount}
          hint="Units visible to students"
          icon={<BookOpenCheck className="h-5 w-5" />}
          tone="violet"
          href={TEACHER_ROUTES.content}
          hrefLabel="Open content manager"
        />
        <StatCard
          label="Avg. assessment score"
          value={
            summary.averageAssessmentPercent !== null
              ? `${summary.averageAssessmentPercent}%`
              : "—"
          }
          hint={
            summary.passRatePercent !== null
              ? `${summary.passRatePercent}% pass rate · ${summary.assessmentSubmissionsCount} submissions`
              : "No submissions yet"
          }
          icon={<Award className="h-5 w-5" />}
          tone="amber"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <DashboardPanel
          title="Learning activity trend"
          description="Quest and assessment events (14 days)"
        >
          <LineChart
            title="Learning activity over the last 14 days"
            data={summary.activityTrend}
            height={210}
            emptyMessage="Activity will chart here once students start completing quests."
          />
        </DashboardPanel>

        <DashboardPanel
          title="Average assessment score by class"
          description="Boss-fight mastery results (0–100%)"
        >
          <BarChart
            title="Average assessment score by class"
            data={summary.scoreByClass}
            maxValue={100}
            valueSuffix="%"
            height={210}
            emptyMessage="Class scores will appear after students submit assessments."
          />
        </DashboardPanel>

        <DashboardPanel
          title="Quest progress"
          description="Student quest completion breakdown"
        >
          <div className="flex min-h-[210px] items-center justify-center">
            <PieChart
              title="Quest progress distribution"
              centerLabel="Quest records"
              size={200}
              data={summary.questStatusBreakdown.map((d) => ({
                ...d,
                color: QUEST_SLICE_COLORS[d.label],
              }))}
              emptyMessage="No quest progress recorded yet."
            />
          </div>
        </DashboardPanel>
      </div>

      <DashboardPanel
        title="Recent learning activity"
        description="Latest quest progress and assessment submissions from your classes"
        action={
          summary.recentActivity.length > 0 ? (
            <Badge variant="secondary" className="tabular-nums">
              {summary.recentActivity.length} recent
            </Badge>
          ) : undefined
        }
      >
        {summary.recentActivity.length === 0 ? (
          <EmptyState
            title="No recent learning activity"
            description="Student quest completions and assessment submissions from your classes will appear here."
          />
        ) : (
          <div className="space-y-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Activity</TableHead>
                  <TableHead className="text-right">Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {feed.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">
                      <span className="flex items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary"
                        >
                          {item.studentName.slice(0, 1).toUpperCase()}
                        </span>
                        {item.studentName}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn(
                          "gap-1 capitalize",
                          item.activityType === "assessment"
                            ? "border-amber-500/40 text-amber-700"
                            : "border-sky-500/40 text-sky-700"
                        )}
                      >
                        <CheckCircle2
                          className="h-3 w-3"
                          aria-hidden="true"
                        />
                        {item.activityType}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {item.summary}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right text-xs text-muted-foreground">
                      {new Date(item.occurredAt).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <PaginationNav
              slice={feed}
              label="activities"
              buildHref={(p) =>
                p <= 1
                  ? TEACHER_ROUTES.overview
                  : `${TEACHER_ROUTES.overview}?page=${p}`
              }
            />
          </div>
        )}
      </DashboardPanel>

      <p className="text-center text-xs text-muted-foreground">
        Looking for something else?{" "}
        <Link
          href={TEACHER_ROUTES.content}
          className="font-medium text-primary hover:underline"
        >
          Manage learning content
        </Link>{" "}
        to publish units and lessons for your students.
      </p>
    </div>
  );
}
