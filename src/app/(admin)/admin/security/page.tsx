import { redirect } from "next/navigation";
import { ADMIN_ROUTES } from "@/modules/administrator/routes";

export default function LegacyAdminSecurityRedirect() {
  redirect(ADMIN_ROUTES.auditLogs);
}
