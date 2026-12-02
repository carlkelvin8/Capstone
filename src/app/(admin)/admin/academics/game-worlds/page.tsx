import { redirect } from "next/navigation";
import { ACADEMIC_ROUTES } from "@/modules/academic-management/routes";

export default function LegacyGameWorldsRedirect() {
  redirect(ACADEMIC_ROUTES.worlds);
}
