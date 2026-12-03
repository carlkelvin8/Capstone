import Link from "next/link";
import { ShieldCheck, Users } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { DashboardHero } from "@/shared/ui/dashboard";
import type { UserRole } from "@/shared/supabase/types";
import { AdminDashboard } from "../components/AdminDashboard";
import { ADMIN_ROUTES } from "../routes";
import { getAdminOverview } from "../service";

interface AdminOverviewPageProps {
  actorRole: UserRole;
  page?: number;
}

export async function AdminOverviewPage({
  actorRole,
  page = 1,
}: AdminOverviewPageProps) {
  const stats = await getAdminOverview(actorRole);

  return (
    <div className="space-y-6">
      <DashboardHero
        eyebrow="Administrator console"
        title="Administrator Overview"
        description="Monitor platform adoption, curriculum publishing status, and recent administrative or security activity."
        actions={
          <>
            <Button asChild>
              <Link href={ADMIN_ROUTES.users}>
                <Users className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Manage Users
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={ADMIN_ROUTES.auditLogs}>
                <ShieldCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Audit Logs
              </Link>
            </Button>
          </>
        }
      />
      <AdminDashboard stats={stats} page={page} />
    </div>
  );
}
