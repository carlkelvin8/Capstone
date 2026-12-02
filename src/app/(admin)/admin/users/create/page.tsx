import { requireRole } from "@/modules/authentication/auth";
import { AdminCreateUserPage } from "@/modules/administrator/pages/AdminCreateUserPage";

export default async function AdminCreateUserRoute() {
  await requireRole(["admin"]);
  return <AdminCreateUserPage />;
}
