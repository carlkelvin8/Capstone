import { redirect } from "next/navigation";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";

export default function LegacyTeacherAssessmentsRedirect() {
  redirect(LEARNING_CONTENT_ROUTES.assessments);
}
