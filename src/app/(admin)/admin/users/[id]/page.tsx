import { requireRole } from "@/modules/authentication/auth";
import { AdminUserDetailPage } from "@/modules/administrator/pages/AdminUserDetailPage";

interface AdminUserDetailRouteProps {
  params: Promise<{ id: string }>;
}

export default async function AdminUserDetailRoute({
  params,
}: AdminUserDetailRouteProps) {
  const session = await requireRole(["admin"]);
  const { id } = await params;

  return (
    <AdminUserDetailPage
      actorRole={session.profile.role}
      currentAdminId={session.userId}
      userId={id}
    />
  );
}
