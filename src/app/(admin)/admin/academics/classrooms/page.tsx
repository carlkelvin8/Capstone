import { redirect } from "next/navigation";
import { ACADEMIC_ROUTES } from "@/modules/academic-management/routes";

export default function LegacyClassroomsRedirect() {
  redirect(ACADEMIC_ROUTES.classes);
}
