import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";
import { AuditLogTable } from "@/modules/system-security/components/AuditLogTable";
import type { UserRole } from "@/shared/supabase/types";
import { ADMIN_ROUTES } from "../routes";
import type { AuditLogQueryInput } from "../schemas";
import { getAdminAuditLogsPaginated } from "../service";

interface AdminAuditLogsPageProps {
  actorRole: UserRole;
  query: Partial<AuditLogQueryInput>;
}

export async function AdminAuditLogsPage({
  actorRole,
  query,
}: AdminAuditLogsPageProps) {
  const result = await getAdminAuditLogsPaginated(actorRole, query);
  const totalPages = Math.max(1, Math.ceil(result.totalCount / result.pageSize));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Logs"
        description="Chronological record of authentication and administrative actions."
        primaryAction={
          <Button asChild variant="outline">
            <Link href={ADMIN_ROUTES.system}>Back to System</Link>
          </Button>
        }
      />

      <AuditLogTable logs={result.logs} />

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Showing {result.logs.length} of {result.totalCount} events (Page{" "}
          {result.page} of {totalPages})
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={result.page <= 1}
            asChild={result.page > 1}
          >
            {result.page > 1 ? (
              <Link href={`${ADMIN_ROUTES.auditLogs}?page=${result.page - 1}`}>
                Previous
              </Link>
            ) : (
              <span>Previous</span>
            )}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={result.page >= totalPages}
            asChild={result.page < totalPages}
          >
            {result.page < totalPages ? (
              <Link href={`${ADMIN_ROUTES.auditLogs}?page=${result.page + 1}`}>
                Next
              </Link>
            ) : (
              <span>Next</span>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
