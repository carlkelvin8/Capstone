import { redirect } from "next/navigation";

export default function StudentSkyRunRoute() {
  redirect("/student/worlds?mode=sky-run");
}
