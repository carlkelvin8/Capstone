import { redirect } from "next/navigation";
import { STUDENT_ROUTES } from "@/modules/student/routes";

export default function LegacyStudentRewardsRedirect() {
  redirect(STUDENT_ROUTES.achievements);
}
