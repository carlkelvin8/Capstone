import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import { AuditLogTable } from "@/modules/system-security/components/AuditLogTable";
import type { UserRole } from "@/shared/supabase/types";
import { ADMIN_ROUTES } from "../routes";
import { getAdminOverview } from "../service";

interface AdminOverviewPageProps {
  actorRole: UserRole;
}

export async function AdminOverviewPage({ actorRole }: AdminOverviewPageProps) {
  const stats = await getAdminOverview(actorRole);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Administrator Overview"
        description="Platform metrics and recent administrative or security activity."
        primaryAction={
          <Button asChild>
            <Link href={ADMIN_ROUTES.users}>Manage users</Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Students
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{stats.totalStudents}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Teachers
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{stats.totalTeachers}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Active Classrooms
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{stats.activeClassrooms}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Published Content
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">
              {stats.publishedContentCount}
            </p>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Recent Activity</h2>
          <Link
            href={ADMIN_ROUTES.auditLogs}
            className="text-sm font-medium text-primary hover:underline"
          >
            View all audit logs
          </Link>
        </div>
        <AuditLogTable logs={stats.recentActivity} />
      </section>
    </div>
  );
}
