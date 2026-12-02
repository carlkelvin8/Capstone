import { redirect } from "next/navigation";
import { CLASSROOM_ROUTES } from "@/modules/classroom-management/routes";

export default function LegacyTeacherClassroomsRedirect() {
  redirect(CLASSROOM_ROUTES.teacherList);
}
