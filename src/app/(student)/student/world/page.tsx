import { redirect } from "next/navigation";
import { STUDENT_ROUTES } from "@/modules/student/routes";

export default function LegacyStudentWorldRedirect() {
  redirect(STUDENT_ROUTES.worlds);
}
