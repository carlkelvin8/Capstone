import { requireRole } from "@/modules/authentication/auth";
import { AdminSystemPage } from "@/modules/administrator/pages/AdminSystemPage";

export default async function AdminSystemRoute() {
  const session = await requireRole(["admin"]);
  return <AdminSystemPage actorRole={session.profile.role} />;
}
