import { PageHeader } from "@/shared/ui/page-header";
import type { UserRole } from "@/shared/supabase/types";
import { getSecurityAuditLogs } from "../service";
import { AuditLogTable } from "../components/AuditLogTable";

interface SecurityAuditPageProps {
  actorRole: UserRole;
}

export async function SecurityAuditPage({ actorRole }: SecurityAuditPageProps) {
  const logs = await getSecurityAuditLogs(actorRole, { limit: 50 });

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Security & Audit Logs"
        description="Review role-based access enforcement and administrative security events."
      />
      <AuditLogTable logs={logs} />
    </div>
  );
}
