import { requireRole } from "@/modules/authentication/auth";
import { AdminAcademicsPage } from "@/modules/administrator/pages/AdminAcademicsPage";

export default async function AdminAcademicsRoute() {
  const session = await requireRole(["admin"]);
  return <AdminAcademicsPage actorRole={session.profile.role} />;
}
