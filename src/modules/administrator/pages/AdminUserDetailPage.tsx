import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import { AuditLogTable } from "@/modules/system-security/components/AuditLogTable";
import type { UserRole } from "@/shared/supabase/types";
import { UserDetailActionMenu } from "../components/UserDetailActionMenu";
import { ADMIN_ROUTES } from "../routes";
import { getAdminUserDetail } from "../service";

interface AdminUserDetailPageProps {
  actorRole: UserRole;
  currentAdminId: string;
  userId: string;
}

export async function AdminUserDetailPage({
  actorRole,
  currentAdminId,
  userId,
}: AdminUserDetailPageProps) {
  const { user, auditHistory } = await getAdminUserDetail(actorRole, userId);
  const isSelf = user.id === currentAdminId;

  return (
    <div className="space-y-6">
      <PageHeader
        title={user.full_name}
        description={user.email}
        primaryAction={
          <Button asChild>
            <Link href={ADMIN_ROUTES.userEdit(user.id)}>Edit User</Link>
          </Button>
        }
        secondaryMenu={
          <UserDetailActionMenu
            userId={user.id}
            isActive={user.is_active}
            isSelf={isSelf}
          />
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Account Summary</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <p className="text-muted-foreground">Role</p>
            <Badge variant="secondary" className="mt-1 capitalize">
              {user.role}
            </Badge>
          </div>
          <div>
            <p className="text-muted-foreground">Status</p>
            <Badge
              variant={user.is_active ? "outline" : "destructive"}
              className="mt-1"
            >
              {user.is_active ? "Active" : "Inactive"}
            </Badge>
          </div>
          <div>
            <p className="text-muted-foreground">Created</p>
            <p className="mt-1 font-mono text-xs">
              {new Date(user.created_at).toLocaleString()}
            </p>
          </div>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Recent Account Activity</h2>
        <AuditLogTable logs={auditHistory} />
      </section>
    </div>
  );
}
