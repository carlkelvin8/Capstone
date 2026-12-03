import {
  Activity,
  BookOpenCheck,
  GraduationCap,
  School,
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
import { paginate } from "@/shared/utils/paginate";
import type { AdminOverviewStats } from "../db";
import { ADMIN_ROUTES } from "../routes";

interface AdminDashboardProps {
  stats: AdminOverviewStats;
  page: number;
  pageSize?: number;
}

const CONTENT_STATUS_COLORS: Record<string, string> = {
  Published: "#34d399",
  Draft: "#fbbf24",
  Archived: "#94a3b8",
};

export function AdminDashboard({
  stats,
  page,
  pageSize = 10,
}: AdminDashboardProps) {
  const feed = paginate(stats.recentActivity, page, pageSize);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total students"
          value={stats.totalStudents}
          hint="Registered learner accounts"
          icon={<Users className="h-5 w-5" />}
          tone="blue"
          href={ADMIN_ROUTES.users}
          hrefLabel="Manage users"
        />
        <StatCard
          label="Total teachers"
          value={stats.totalTeachers}
          hint="Active faculty accounts"
          icon={<GraduationCap className="h-5 w-5" />}
          tone="green"
          href={ADMIN_ROUTES.users}
          hrefLabel="View directory"
        />
        <StatCard
          label="Active classrooms"
          value={stats.activeClassrooms}
          hint="Non-archived sections"
          icon={<School className="h-5 w-5" />}
          tone="amber"
          href={ADMIN_ROUTES.academics}
          hrefLabel="Manage academics"
        />
        <StatCard
          label="Published content"
          value={stats.publishedContentCount}
          hint="Live learning units"
          icon={<BookOpenCheck className="h-5 w-5" />}
          tone="violet"
          href={ADMIN_ROUTES.academics}
          hrefLabel="View curriculum"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <DashboardPanel
          title="Platform activity trend"
          description="Audit and system events (last 14 days)"
        >
          <LineChart
            title="Platform activity trend over the last 14 days"
            data={stats.activityTrend}
            height={210}
            emptyMessage="System activity will appear here as users interact."
          />
        </DashboardPanel>

        <DashboardPanel
          title="Users by role"
          description="Account distribution across portals"
        >
          <BarChart
            title="Users by role"
            data={stats.usersByRole}
            height={210}
            emptyMessage="No user accounts found yet."
          />
        </DashboardPanel>

        <DashboardPanel
          title="Learning content status"
          description="Curriculum units by publishing state"
        >
          <div className="flex min-h-[210px] items-center justify-center">
            <PieChart
              title="Learning content by status"
              centerLabel="Units"
              size={200}
              data={stats.contentByStatus.map((d) => ({
                ...d,
                color: CONTENT_STATUS_COLORS[d.label],
              }))}
              emptyMessage="No learning units created yet."
            />
          </div>
        </DashboardPanel>
      </div>

      <DashboardPanel
        title="Recent administrative & security activity"
        description="Latest sign-ins, content updates, and role changes"
        action={
          stats.recentActivity.length > 0 ? (
            <Badge variant="secondary" className="tabular-nums">
              {stats.recentActivity.length} total
            </Badge>
          ) : undefined
        }
      >
        {stats.recentActivity.length === 0 ? (
          <EmptyState
            title="No security events recorded"
            description="Audit events for sign-ins, role updates, and policy changes will appear here."
          />
        ) : (
          <div className="space-y-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Timestamp</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Resource</TableHead>
                  <TableHead className="text-right">Actor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {feed.items.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                      {new Date(log.created_at).toLocaleString()}
                    </TableCell>
                    <TableCell className="font-medium">
                      <span className="inline-flex items-center gap-2">
                        <Activity
                          className="h-3.5 w-3.5 text-primary"
                          aria-hidden="true"
                        />
                        {log.action}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {log.resource_type}
                      {log.resource_id ? ` (${log.resource_id})` : ""}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-muted-foreground">
                      {log.actor_id ?? "system"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <PaginationNav
              slice={feed}
              label="events"
              buildHref={(p) =>
                p <= 1
                  ? ADMIN_ROUTES.overview
                  : `${ADMIN_ROUTES.overview}?page=${p}`
              }
            />
          </div>
        )}
      </DashboardPanel>
    </div>
  );
}
