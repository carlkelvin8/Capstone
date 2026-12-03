import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";
import type { UserRole } from "@/shared/supabase/types";
import { UserDirectoryTable } from "../components/UserDirectoryTable";
import { UserFiltersBar } from "../components/UserFiltersBar";
import { ADMIN_ROUTES } from "../routes";
import type { UserFilterInput } from "../schemas";
import { getAdminUsersPaginated } from "../service";

interface AdminUsersPageProps {
  actorRole: UserRole;
  currentAdminId: string;
  filters: Partial<UserFilterInput>;
}

export async function AdminUsersPage({
  actorRole,
  currentAdminId,
  filters,
}: AdminUsersPageProps) {
  const result = await getAdminUsersPaginated(actorRole, filters);

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management"
        description="Search, filter, invite, and manage platform accounts."
        primaryAction={
          <Button asChild>
            <Link href={ADMIN_ROUTES.userCreate}>Add User</Link>
          </Button>
        }
      />
      <Button asChild variant="outline"><Link href="/admin/users/import">Bulk CSV Import & Enroll</Link></Button>
      <UserFiltersBar
        initialQuery={filters.q ?? ""}
        initialRole={filters.role ?? "all"}
        initialStatus={filters.status ?? "all"}
      />
      <UserDirectoryTable
        users={result.users}
        totalCount={result.totalCount}
        page={result.page}
        pageSize={result.pageSize}
        currentAdminId={currentAdminId}
      />
    </div>
  );
}
