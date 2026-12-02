import { requireRole } from "@/modules/authentication/auth";
import { AdminAuditLogsPage } from "@/modules/administrator/pages/AdminAuditLogsPage";
import { auditLogQuerySchema } from "@/modules/administrator/schemas";

interface AdminAuditLogsRouteProps {
  searchParams: Promise<{ action?: string; page?: string }>;
}

export default async function AdminAuditLogsRoute({
  searchParams,
}: AdminAuditLogsRouteProps) {
  const session = await requireRole(["admin"]);
  const raw = await searchParams;
  const query = auditLogQuerySchema.parse({
    action: raw.action,
    page: raw.page,
  });

  return <AdminAuditLogsPage actorRole={session.profile.role} query={query} />;
}
