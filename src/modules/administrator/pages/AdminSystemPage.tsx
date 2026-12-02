import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import type { UserRole } from "@/shared/supabase/types";
import { ADMIN_ROUTES } from "../routes";
import { getSystemHealthStatus } from "../service";

interface AdminSystemPageProps {
  actorRole: UserRole;
}

export async function AdminSystemPage({ actorRole }: AdminSystemPageProps) {
  const health = await getSystemHealthStatus(actorRole);

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Administration"
        description="Platform settings, security controls, and system health."
        primaryAction={
          <Button asChild>
            <Link href={ADMIN_ROUTES.auditLogs}>View Audit Logs</Link>
          </Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>System Health</CardTitle>
            <CardDescription>
              Live connectivity and runtime environment status.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Supabase Configuration</span>
              <Badge variant={health.supabaseConfigured ? "outline" : "destructive"}>
                {health.supabaseConfigured ? "Configured" : "Missing"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Database Connectivity</span>
              <Badge variant={health.databaseConnected ? "outline" : "destructive"}>
                {health.databaseConnected
                  ? `Connected (${health.databaseLatencyMs} ms)`
                  : "Disconnected"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Environment</span>
              <span className="font-mono text-xs">{health.nodeEnv}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Security &amp; Platform Settings</CardTitle>
            <CardDescription>
              Active authentication and database protection policies.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">PostgreSQL RLS</span>
              <Badge variant="outline">
                {health.rlsEnforced ? "Enabled" : "Disabled"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Auth Rate Limiting</span>
              <Badge variant="outline">
                {health.rateLimitingEnabled ? "Active" : "Inactive"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Audit Trail</span>
              <Link
                href={ADMIN_ROUTES.auditLogs}
                className="font-medium text-primary hover:underline"
              >
                Inspect logs
              </Link>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Gamification Policies</span>
              <Link
                href="/admin/system/gamification"
                className="font-medium text-primary hover:underline"
              >
                Configure rewards &amp; levels
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
