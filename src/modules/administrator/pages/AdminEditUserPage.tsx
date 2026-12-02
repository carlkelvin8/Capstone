import { PageHeader } from "@/shared/ui/page-header";
import type { UserRole } from "@/shared/supabase/types";
import { EditUserForm } from "../components/EditUserForm";
import { getAdminUserDetail } from "../service";

interface AdminEditUserPageProps {
  actorRole: UserRole;
  currentAdminId: string;
  userId: string;
}

export async function AdminEditUserPage({
  actorRole,
  currentAdminId,
  userId,
}: AdminEditUserPageProps) {
  const { user } = await getAdminUserDetail(actorRole, userId);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${user.full_name}`}
        description="Update display name, assigned role, and activation status."
      />
      <EditUserForm user={user} isSelf={user.id === currentAdminId} />
    </div>
  );
}
