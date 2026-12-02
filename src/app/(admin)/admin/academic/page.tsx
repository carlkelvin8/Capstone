import { redirect } from "next/navigation";
import { ADMIN_ROUTES } from "@/modules/administrator/routes";

export default function LegacyAdminAcademicRedirect() {
  redirect(ADMIN_ROUTES.academics);
}
