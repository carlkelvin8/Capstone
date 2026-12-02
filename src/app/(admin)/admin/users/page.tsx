import { requireRole } from "@/modules/authentication/auth";
import { AdminUsersPage } from "@/modules/administrator/pages/AdminUsersPage";
import { userFilterSchema } from "@/modules/administrator/schemas";

interface AdminUsersRouteProps {
  searchParams: Promise<{
    q?: string;
    role?: string;
    status?: string;
    page?: string;
  }>;
}

export default async function AdminUsersRoute({
  searchParams,
}: AdminUsersRouteProps) {
  const session = await requireRole(["admin"]);
  const raw = await searchParams;
  const filters = userFilterSchema.parse({
    q: raw.q,
    role: raw.role,
    status: raw.status,
    page: raw.page,
  });

  return (
    <AdminUsersPage
      actorRole={session.profile.role}
      currentAdminId={session.userId}
      filters={filters}
    />
  );
}
