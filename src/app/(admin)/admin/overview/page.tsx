import { requireRole } from "@/modules/authentication/auth";
import { AdminOverviewPage } from "@/modules/administrator/pages/AdminOverviewPage";

export default async function AdminOverviewRoute() {
  const session = await requireRole(["admin"]);
  return <AdminOverviewPage actorRole={session.profile.role} />;
}
