import { redirect } from "next/navigation";
import { ADMIN_ROUTES } from "@/modules/administrator/routes";

export default function AdminRootRedirect() {
  redirect(ADMIN_ROUTES.overview);
}
