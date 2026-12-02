import { redirect } from "next/navigation";
import { TEACHER_ROUTES } from "@/modules/teacher/routes";

export default function TeacherRootRedirect() {
  redirect(TEACHER_ROUTES.overview);
}
