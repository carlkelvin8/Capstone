import { requireRole } from "@/modules/authentication/auth";
import { AdminEditUserPage } from "@/modules/administrator/pages/AdminEditUserPage";

interface AdminEditUserRouteProps {
  params: Promise<{ id: string }>;
}

export default async function AdminEditUserRoute({
  params,
}: AdminEditUserRouteProps) {
  const session = await requireRole(["admin"]);
  const { id } = await params;

  return (
    <AdminEditUserPage
      actorRole={session.profile.role}
      currentAdminId={session.userId}
      userId={id}
    />
  );
}
