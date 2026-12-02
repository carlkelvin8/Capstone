import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";
import { ADMIN_ROUTES } from "@/modules/administrator/routes";
import { requireRole } from "@/modules/authentication/auth";
import { AdminGamificationConfigPanel } from "@/modules/gamification/components/AdminGamificationConfigPanel";
import { getAdminGamificationConfig } from "@/modules/gamification/service";

export default async function AdminGamificationConfigRoute() {
  const session = await requireRole(["admin"]);
  const config = await getAdminGamificationConfig(session.profile.role);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gamification Rules & Limits"
        description="Configure administrator-approved teacher reward caps, level thresholds, and achievement badges."
        primaryAction={
          <Button asChild variant="outline">
            <Link href={ADMIN_ROUTES.system}>Back to System</Link>
          </Button>
        }
      />
      <AdminGamificationConfigPanel
        limits={config.limits}
        thresholds={config.thresholds}
        badges={config.badges}
      />
    </div>
  );
}
